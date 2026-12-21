import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, auth, parse, HttpError, ageOf, distanceKm, pair, today } from '../lib.js';
import { publicProfile } from '../profiles.js';
import { config } from '../config.js';
import { notify } from '../realtime.js';
import { matchSummary, matchInclude } from './matches.js';
import { planOf, needPlan, isIncognito, wantsVerifiedOnly, isUnlimited } from '../plans.js';

const r = Router();
r.use(auth);

const include = { photos: { orderBy: { position: 'asc' } }, answers: true };

async function relations(me) {
  const [blocks, swiped, matches, likedMe] = await Promise.all([
    db.block.findMany({ where: { OR: [{ blockerId: me.id }, { blockedId: me.id }] } }),
    db.swipe.findMany({ where: { fromId: me.id }, select: { toId: true } }),
    db.match.findMany({ where: { OR: [{ userAId: me.id }, { userBId: me.id }] }, select: { userAId: true, userBId: true } }),
    db.swipe.findMany({ where: { toId: me.id, kind: { in: ['like', 'spark'] } }, select: { fromId: true } }),
  ]);
  const blocked = new Set(blocks.flatMap((b) => [b.blockerId, b.blockedId]));
  blocked.delete(me.id);
  return {
    blocked,
    swiped: new Set(swiped.map((s) => s.toId)),
    matched: new Set(matches.flatMap((m) => [m.userAId, m.userBId]).filter((id) => id !== me.id)),
    likedMe: new Set(likedMe.map((s) => s.fromId)),
  };
}

/** Everyone the signed-in user could be shown, honouring both people's preferences. */
async function candidates(me, rel) {
  const myAge = ageOf(me.birthdate);
  const now = new Date();
  const bornBefore = new Date(Date.UTC(now.getUTCFullYear() - me.ageMin, now.getUTCMonth(), now.getUTCDate()));
  const bornAfter = new Date(Date.UTC(now.getUTCFullYear() - me.ageMax - 1, now.getUTCMonth(), now.getUTCDate()));
  const exclude = [me.id, ...rel.blocked, ...rel.swiped, ...rel.matched];
  const users = await db.user.findMany({
    where: {
      id: { notIn: exclude },
      banned: false,
      mode: me.mode,
      gender: { in: me.interestedIn },
      interestedIn: { has: me.gender },
      ageMin: { lte: myAge },
      ageMax: { gte: myAge },
      birthdate: { gt: bornAfter, lte: bornBefore },
      photos: { some: {} },
      ...(wantsVerifiedOnly(me) ? { verified: 'verified' } : {}),
    },
    include,
    orderBy: { lastActive: 'desc' },
    take: 500,
  });
  return users.filter((u) => {
    if (isIncognito(u) && !rel.likedMe.has(u.id)) return false;
    if (wantsVerifiedOnly(u) && me.verified !== 'verified') return false;
    const d = distanceKm(me, u);
    return d == null || d <= me.maxDistanceKm;
  });
}

r.get('/discover', async (req, res) => {
  const me = req.user;
  const rel = await relations(me);
  const now = Date.now();
  const cards = (await candidates(me, rel)).map((u) => {
    const p = publicProfile(u, me);
    const boosted = u.boostedUntil && u.boostedUntil.getTime() > now;
    const activeDays = (now - u.lastActive.getTime()) / 864e5;
    p._score = (p.compat ?? 50) + (boosted ? 40 : 0) + (rel.likedMe.has(u.id) ? 12 : 0) - Math.min(activeDays, 14) + Math.random() * 8;
    return p;
  });
  cards.sort((a, b) => b._score - a._score);
  res.json(cards.slice(0, 20).map(({ _score, ...c }) => c));
});

const SwipeBody = z.object({
  toId: z.string(),
  kind: z.enum(['like', 'pass', 'spark']),
  promptIndex: z.number().int().min(0).max(2).optional(),
  comment: z.string().trim().max(300).optional(),
});

async function useDaily(userId, field, limit) {
  const day = today();
  const u = await db.dailyUsage.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  if (u[field] >= limit) return false;
  await db.dailyUsage.update({ where: { userId_day: { userId, day } }, data: { [field]: { increment: 1 } } });
  return true;
}

r.post('/swipes', async (req, res) => {
  const me = req.user;
  const b = parse(SwipeBody, req.body);
  if (b.toId === me.id) throw new HttpError(400, 'You cannot swipe on yourself');
  const target = await db.user.findUnique({ where: { id: b.toId }, include });
  if (!target || target.banned) throw new HttpError(404, 'Profile not found');
  const block = await db.block.findFirst({ where: { OR: [{ blockerId: me.id, blockedId: target.id }, { blockerId: target.id, blockedId: me.id }] } });
  if (block) throw new HttpError(404, 'Profile not found');
  if (await db.swipe.findUnique({ where: { fromId_toId: { fromId: me.id, toId: target.id } } })) throw new HttpError(409, 'You already decided on this profile');
  const plan = planOf(me);
  if (b.kind !== 'pass' && !(await useDaily(me.id, 'likes', plan.likesPerDay))) {
    needPlan(me, (p) => isUnlimited(p.likesPerDay), `You have used today's ${plan.likesPerDay} likes. They refill at midnight UTC, or go unlimited with Plus.`);
  }
  if (b.kind === 'spark' && !(await useDaily(me.id, 'sparks', plan.sparksPerDay))) {
    if (plan.id === 'free') needPlan(me, () => false, 'No Sparks left today. Plus gives you 5 a day.');
    throw new HttpError(429, 'No Sparks left today. They refill at midnight UTC.');
  }

  const prompt = b.promptIndex != null && Array.isArray(target.prompts) ? target.prompts[b.promptIndex] : null;
  await db.swipe.create({
    data: { fromId: me.id, toId: target.id, kind: b.kind, promptIndex: prompt ? b.promptIndex : null, comment: b.kind === 'pass' ? null : b.comment || null },
  });
  if (b.kind === 'pass') return res.json({ match: null });

  const back = await db.swipe.findUnique({ where: { fromId_toId: { fromId: target.id, toId: me.id } } });
  if (!back || back.kind === 'pass') {
    await notify(target.id, 'liked', { spark: b.kind === 'spark' }, b.kind === 'spark' ? { title: 'Someone sent you a Spark', body: 'Open Perfect Matchup to see who.' } : { title: 'You have a new like', body: 'Someone likes you. Open Perfect Matchup to see.' });
    return res.json({ match: null });
  }

  const [a, bId] = pair(me.id, target.id);
  const swipes = [back, await db.swipe.findUnique({ where: { fromId_toId: { fromId: me.id, toId: target.id } } })];
  const comments = swipes.filter((s) => s.comment);
  const match = await db.match.upsert({
    where: { userAId_userBId: { userAId: a, userBId: bId } },
    create: {
      userAId: a,
      userBId: bId,
      expiresAt: comments.length ? null : new Date(Date.now() + config.limits.matchHours * 3600e3),
      videoRoom: crypto.randomBytes(12).toString('hex'),
    },
    update: { unmatchedAt: null },
  });
  for (const s of comments) {
    const owner = s.fromId === me.id ? target : me; // the comment is about the other person's prompt
    const q = Array.isArray(owner.prompts) && s.promptIndex != null ? owner.prompts[s.promptIndex] : null;
    await db.message.create({ data: { matchId: match.id, senderId: s.fromId, kind: 'comment', body: s.comment, meta: q ? { prompt: q.q, answer: q.a } : undefined } });
  }
  const full = await db.match.findUnique({ where: { id: match.id }, include: matchInclude });
  await notify(target.id, 'match', await matchSummary(full, target), { title: 'New match', body: `You and ${me.name} like each other.`, data: { matchId: match.id } });
  res.json({ match: await matchSummary(full, me) });
});

r.post('/swipes/rewind', async (req, res) => {
  needPlan(req.user, (p) => p.rewind, 'Rewind is part of Plus. Undo any swipe from the last hour.');
  const last = await db.swipe.findFirst({ where: { fromId: req.user.id }, orderBy: { createdAt: 'desc' } });
  if (!last || Date.now() - last.createdAt.getTime() > 60 * 60e3) throw new HttpError(400, 'Nothing to rewind');
  const [a, b] = pair(last.fromId, last.toId);
  if (await db.match.findUnique({ where: { userAId_userBId: { userAId: a, userBId: b } } })) throw new HttpError(400, 'You already matched with them, so there is nothing to undo');
  await db.swipe.delete({ where: { id: last.id } });
  if (last.kind === 'spark') {
    await db.dailyUsage.updateMany({ where: { userId: req.user.id, day: today(), sparks: { gt: 0 } }, data: { sparks: { decrement: 1 } } });
  }
  const u = await db.user.findUnique({ where: { id: last.toId }, include });
  res.json(publicProfile(u, req.user));
});

r.get('/likes', async (req, res) => {
  const me = req.user;
  const rel = await relations(me);
  const [swipes, reveals, usage] = await Promise.all([
    db.swipe.findMany({
      where: { toId: me.id, kind: { in: ['like', 'spark'] }, from: { banned: false } },
      include: { from: { include } },
      orderBy: { createdAt: 'desc' },
    }),
    db.reveal.findMany({ where: { userId: me.id } }),
    db.dailyUsage.findUnique({ where: { userId_day: { userId: me.id, day: today() } } }),
  ]);
  const plan = planOf(me);
  const seeAll = isUnlimited(plan.revealsPerDay);
  const revealed = new Set(reveals.map((x) => x.revealedId));
  const list = swipes
    .filter((s) => !rel.swiped.has(s.fromId) && !rel.matched.has(s.fromId) && !rel.blocked.has(s.fromId))
    .map((s) => {
      const open = seeAll || revealed.has(s.fromId);
      return open
        ? { key: s.id, revealed: true, spark: s.kind === 'spark', comment: s.comment, profile: publicProfile(s.from, me) }
        : { key: s.id, revealed: false, spark: s.kind === 'spark', blurPhoto: s.from.photos[0]?.blurUrl || null };
    });
  res.json({ likes: list, revealsLeft: seeAll ? null : Math.max(0, plan.revealsPerDay - (usage?.reveals || 0)) });
});

r.post('/likes/:key/reveal', async (req, res) => {
  const s = await db.swipe.findUnique({ where: { id: req.params.key } });
  if (!s || s.toId !== req.user.id || s.kind === 'pass') throw new HttpError(404, 'Like not found');
  const already = await db.reveal.findUnique({ where: { userId_revealedId: { userId: req.user.id, revealedId: s.fromId } } });
  if (!already) {
    if (!(await useDaily(req.user.id, 'reveals', planOf(req.user).revealsPerDay))) needPlan(req.user, (p) => isUnlimited(p.revealsPerDay), 'You have used today\'s free reveal. Plus shows you everyone who likes you.');
    await db.reveal.create({ data: { userId: req.user.id, revealedId: s.fromId } });
  }
  const u = await db.user.findUnique({ where: { id: s.fromId }, include });
  res.json(publicProfile(u, req.user));
});

r.get('/picks', async (req, res) => {
  const me = req.user;
  const day = today();
  const rel = await relations(me);
  const tie = (id) => crypto.createHash('md5').update(day + id + me.id).digest()[0];
  const list = (await candidates(me, rel))
    .map((u) => publicProfile(u, me))
    .sort((a, b) => (b.compat ?? -1) - (a.compat ?? -1) || tie(a.id) - tie(b.id))
    .slice(0, config.limits.picksPerDay);
  const next = new Date(day + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  res.json({ picks: list, nextDropAt: next.toISOString() });
});

r.get('/profiles/:id', async (req, res) => {
  const me = req.user;
  const u = await db.user.findUnique({ where: { id: req.params.id }, include });
  if (!u || u.banned) throw new HttpError(404, 'Profile not found');
  if (u.id === me.id) return res.json(publicProfile(u, me, { matched: true, swiped: true, self: true }));
  const rel = await relations(me);
  if (rel.blocked.has(u.id)) throw new HttpError(404, 'Profile not found');
  if (isIncognito(u) && !rel.likedMe.has(u.id) && !rel.matched.has(u.id)) throw new HttpError(404, 'Profile not found');
  if (rel.likedMe.has(u.id) && !rel.matched.has(u.id)) {
    // Someone who liked you stays hidden until revealed, unless they are also in your normal feed.
    const shown = await db.reveal.findUnique({ where: { userId_revealedId: { userId: me.id, revealedId: u.id } } });
    if (!shown && isIncognito(u)) throw new HttpError(404, 'Profile not found');
  }
  res.json(publicProfile(u, me, { matched: rel.matched.has(u.id), swiped: rel.swiped.has(u.id) }));
});

export default r;
