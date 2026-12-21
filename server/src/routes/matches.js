import { Router } from 'express';
import { z } from 'zod';
import { db, auth, parse, HttpError } from '../lib.js';
import { publicProfile } from '../profiles.js';
import { notify } from '../realtime.js';
import { THIS_OR_THAT, DATE_IDEAS } from '../questions.js';
import { config } from '../config.js';
import { isOnline } from '../realtime.js';
import { iceServers } from '../calls.js';
import { isIncognito, planOf } from '../plans.js';

const r = Router();
r.use(auth);

const userInc = { include: { photos: { orderBy: { position: 'asc' } }, answers: true } };
export const matchInclude = { userA: userInc, userB: userInc };

const otherOf = (m, meId) => (m.userAId === meId ? m.userB : m.userA);
const active = (m) => !m.unmatchedAt && (!m.expiresAt || m.expiresAt.getTime() > Date.now());

export function messageOut(m) {
  return { id: m.id, matchId: m.matchId, senderId: m.senderId, kind: m.kind, body: m.body, meta: m.meta, reactions: m.reactions || {}, createdAt: m.createdAt, readAt: m.readAt };
}

export async function matchSummary(m, me) {
  const other = otherOf(m, me.id);
  const [last, unread, feedback, plan] = await Promise.all([
    db.message.findFirst({ where: { matchId: m.id }, orderBy: { createdAt: 'desc' } }),
    db.message.count({ where: { matchId: m.id, senderId: { not: me.id }, readAt: null } }),
    db.dateFeedback.findUnique({ where: { userId_matchId: { userId: me.id, matchId: m.id } } }),
    db.message.findFirst({ where: { matchId: m.id, kind: 'plan', meta: { path: ['status'], equals: 'accepted' } } }),
  ]);
  return {
    id: m.id,
    createdAt: m.createdAt,
    expiresAt: m.expiresAt,
    extended: m.extended,
    // Online now, unless they chose to be private (incognito or Black Ops).
    online: !isIncognito(other) && planOf(other).id !== 'blackops' && isOnline(other.id),
    other: publicProfile(other, me, { matched: true }),
    lastMessage: last ? messageOut(last) : null,
    unread,
    datePlanned: !!plan,
    feedbackGiven: !!feedback,
  };
}

async function load(req) {
  const m = await db.match.findUnique({ where: { id: req.params.id }, include: matchInclude });
  if (!m || (m.userAId !== req.user.id && m.userBId !== req.user.id) || !active(m)) throw new HttpError(404, 'This match is no longer available');
  return m;
}

async function post(m, me, data) {
  const msg = await db.message.create({ data: { matchId: m.id, senderId: me.id, ...data } });
  if (m.expiresAt) await db.match.update({ where: { id: m.id }, data: { expiresAt: null } });
  const other = otherOf(m, me.id);
  const preview = data.kind === 'plan' ? `Date idea: ${data.body}` : data.kind === 'game' ? 'Played This or That with you' : data.body;
  await notify(other.id, 'message', messageOut(msg), { title: me.name, body: preview.slice(0, 120), data: { matchId: m.id } });
  return messageOut(msg);
}

r.get('/rtc/ice', (req, res) => res.json({ iceServers: iceServers(req.user.id) }));

const REACTIONS = ['❤️', '😂', '😮', '🔥', '👏', '😢'];
r.post('/messages/:id/react', async (req, res) => {
  const { emoji } = parse(z.object({ emoji: z.string().nullable() }), req.body);
  if (emoji && !REACTIONS.includes(emoji)) throw new HttpError(400, 'Unknown reaction');
  const msg = await db.message.findUnique({ where: { id: req.params.id }, include: { match: { include: matchInclude } } });
  if (!msg || (msg.match.userAId !== req.user.id && msg.match.userBId !== req.user.id) || !active(msg.match)) throw new HttpError(404, 'Message not found');
  const reactions = { ...(msg.reactions || {}) };
  if (emoji) reactions[req.user.id] = emoji;
  else delete reactions[req.user.id];
  const up = messageOut(await db.message.update({ where: { id: msg.id }, data: { reactions } }));
  const other = otherOf(msg.match, req.user.id);
  await notify(other.id, 'message:update', up, emoji && msg.senderId === other.id ? { title: req.user.name, body: `Reacted ${emoji} to your message`, data: { matchId: msg.matchId } } : null);
  res.json(up);
});

r.get('/matches', async (req, res) => {
  const me = req.user;
  const list = await db.match.findMany({
    where: {
      OR: [{ userAId: me.id }, { userBId: me.id }],
      unmatchedAt: null,
      AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }],
      userA: { banned: false },
      userB: { banned: false },
    },
    include: matchInclude,
    orderBy: { createdAt: 'desc' },
  });
  const out = await Promise.all(list.map((m) => matchSummary(m, me)));
  out.sort((a, b) => new Date(b.lastMessage?.createdAt || b.createdAt) - new Date(a.lastMessage?.createdAt || a.createdAt));
  res.json(out);
});

r.get('/matches/:id', async (req, res) => res.json(await matchSummary(await load(req), req.user)));

r.get('/matches/:id/messages', async (req, res) => {
  const m = await load(req);
  const before = req.query.before ? new Date(String(req.query.before)) : undefined;
  const msgs = await db.message.findMany({
    where: { matchId: m.id, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const unread = await db.message.updateMany({ where: { matchId: m.id, senderId: { not: req.user.id }, readAt: null }, data: { readAt: new Date() } });
  if (unread.count) await notify(otherOf(m, req.user.id).id, 'read', { matchId: m.id });
  res.json(msgs.reverse().map(messageOut));
});

r.post('/matches/:id/messages', async (req, res) => {
  const m = await load(req);
  const { body } = parse(z.object({ body: z.string().trim().min(1).max(2000) }), req.body);
  const first = !(await db.message.count({ where: { matchId: m.id } }));
  const other = otherOf(m, req.user.id);
  // The first message of a match answers the other person's opening move.
  const data = first && other.openingMove ? { kind: 'comment', body, meta: { prompt: `${other.name}'s opening move`, answer: other.openingMove } } : { kind: 'text', body };
  res.status(201).json(await post(m, req.user, data));
});

r.post('/matches/:id/extend', async (req, res) => {
  const m = await load(req);
  if (!m.expiresAt) throw new HttpError(400, 'This chat has already started, so it will not expire');
  if (m.extended) throw new HttpError(400, 'You can extend a match only once');
  const up = await db.match.update({ where: { id: m.id }, data: { extended: true, expiresAt: new Date(m.expiresAt.getTime() + config.limits.matchHours * 3600e3) }, include: matchInclude });
  res.json(await matchSummary(up, req.user));
});

r.delete('/matches/:id', async (req, res) => {
  const m = await load(req);
  await db.match.update({ where: { id: m.id }, data: { unmatchedAt: new Date() } });
  await notify(otherOf(m, req.user.id).id, 'match:removed', { matchId: m.id });
  res.json({ ok: true });
});

r.get('/matches/:id/date-ideas', async (req, res) => {
  const m = await load(req);
  const tags = new Set([...m.userA.tags, ...m.userB.tags].map((t) => t.toLowerCase()));
  const scored = DATE_IDEAS.map((d, i) => ({ ...d, score: d.tags.filter((t) => tags.has(t)).length * 10 - i * 0.1 }));
  res.json(scored.sort((a, b) => b.score - a.score).slice(0, 4).map(({ title, text }) => ({ title, text })));
});

r.post('/matches/:id/plan', async (req, res) => {
  const m = await load(req);
  const b = parse(z.object({ title: z.string().trim().min(1).max(80), text: z.string().max(200).optional(), when: z.string().max(60).optional() }), req.body);
  res.status(201).json(await post(m, req.user, { kind: 'plan', body: b.title, meta: { status: 'proposed', text: b.text || '', when: b.when || '' } }));
});

r.post('/messages/:mid/plan-response', async (req, res) => {
  const { accept } = parse(z.object({ accept: z.boolean() }), req.body);
  const msg = await db.message.findUnique({ where: { id: req.params.mid } });
  if (!msg || msg.kind !== 'plan') throw new HttpError(404, 'Plan not found');
  req.params.id = msg.matchId;
  const m = await load(req);
  if (msg.senderId === req.user.id) throw new HttpError(400, 'Wait for your match to answer');
  const up = await db.message.update({ where: { id: msg.id }, data: { meta: { ...msg.meta, status: accept ? 'accepted' : 'declined' } } });
  const out = messageOut(up);
  await notify(msg.senderId, 'message:update', out, { title: req.user.name, body: accept ? `Said yes to ${msg.body}` : `Can't make ${msg.body}`, data: { matchId: m.id } });
  res.json(out);
});

r.get('/this-or-that', (_req, res) => res.json(THIS_OR_THAT));

r.post('/matches/:id/game', async (req, res) => {
  const m = await load(req);
  const { picks } = parse(z.object({ picks: z.array(z.number().int().min(0).max(1)).length(THIS_OR_THAT.length) }), req.body);
  const me = req.user;
  const waiting = await db.message.findFirst({ where: { matchId: m.id, kind: 'game', meta: { path: ['status'], equals: 'waiting' } }, orderBy: { createdAt: 'desc' } });
  if (waiting && waiting.senderId !== me.id) {
    const theirs = waiting.meta.picks[waiting.senderId];
    const agree = picks.filter((p, i) => p === theirs[i]).length;
    const up = await db.message.update({
      where: { id: waiting.id },
      data: { meta: { ...waiting.meta, status: 'done', picks: { ...waiting.meta.picks, [me.id]: picks }, agree } },
    });
    const out = messageOut(up);
    await notify(waiting.senderId, 'message:update', out, { title: me.name, body: `You agree on ${agree} of ${picks.length} in This or That`, data: { matchId: m.id } });
    return res.json(out);
  }
  if (waiting) throw new HttpError(400, 'Your match has not played yet');
  res.status(201).json(await post(m, me, { kind: 'game', body: 'This or That', meta: { status: 'waiting', questions: THIS_OR_THAT, picks: { [me.id]: picks } } }));
});

r.post('/matches/:id/feedback', async (req, res) => {
  const m = await load(req);
  const { rating } = parse(z.object({ rating: z.number().int().min(1).max(3) }), req.body);
  await db.dateFeedback.upsert({
    where: { userId_matchId: { userId: req.user.id, matchId: m.id } },
    create: { userId: req.user.id, matchId: m.id, rating },
    update: { rating },
  });
  res.json({ ok: true });
});

async function blockUser(meId, otherId) {
  await db.block.upsert({ where: { blockerId_blockedId: { blockerId: meId, blockedId: otherId } }, create: { blockerId: meId, blockedId: otherId }, update: {} });
  const ms = await db.match.findMany({ where: { OR: [{ userAId: meId, userBId: otherId }, { userAId: otherId, userBId: meId }], unmatchedAt: null } });
  for (const m of ms) {
    await db.match.update({ where: { id: m.id }, data: { unmatchedAt: new Date() } });
    await notify(otherId, 'match:removed', { matchId: m.id });
  }
}

r.post('/blocks', async (req, res) => {
  const { userId } = parse(z.object({ userId: z.string() }), req.body);
  if (userId === req.user.id) throw new HttpError(400, 'You cannot block yourself');
  await blockUser(req.user.id, userId);
  res.json({ ok: true });
});

r.post('/reports', async (req, res) => {
  const b = parse(z.object({
    userId: z.string(),
    reason: z.enum(['fake', 'harassment', 'inappropriate', 'scam', 'underage', 'safety', 'other']),
    details: z.string().max(1000).optional(),
  }), req.body);
  if (b.userId === req.user.id) throw new HttpError(400, 'You cannot report yourself');
  if (!(await db.user.findUnique({ where: { id: b.userId } }))) throw new HttpError(404, 'User not found');
  await db.report.create({ data: { reporterId: req.user.id, reportedId: b.userId, reason: b.reason, details: b.details || '' } });
  await blockUser(req.user.id, b.userId);
  res.status(201).json({ ok: true });
});

export default r;
