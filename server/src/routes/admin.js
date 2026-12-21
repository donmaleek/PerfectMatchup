import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { db, auth, adminOnly, parse, HttpError, ageOf } from '../lib.js';
import { config } from '../config.js';
import { notify } from '../realtime.js';
import { planOf } from '../plans.js';

const r = Router();
r.use(auth, adminOnly);

const brief = (u) => ({ id: u.id, name: u.name, email: u.email, age: ageOf(u.birthdate), verified: u.verified, banned: u.banned, photos: (u.photos || []).map((p) => p.url) });

r.get('/stats', async (_req, res) => {
  const day = new Date(Date.now() - 864e5);
  const [users, active, matches, messages, openReports, pending] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { lastActive: { gt: day } } }),
    db.match.count(),
    db.message.count({ where: { createdAt: { gt: day } } }),
    db.report.count({ where: { status: 'open' } }),
    db.user.count({ where: { verified: 'pending' } }),
  ]);
  res.json({ users, activeToday: active, matches, messagesToday: messages, openReports, pendingVerifications: pending });
});

r.get('/reports', async (_req, res) => {
  const list = await db.report.findMany({
    where: { status: 'open' },
    include: { reporter: { include: { photos: true } }, reported: { include: { photos: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const counts = await db.report.groupBy({ by: ['reportedId'], _count: true });
  const n = new Map(counts.map((c) => [c.reportedId, c._count]));
  res.json(list.map((x) => ({ id: x.id, reason: x.reason, details: x.details, createdAt: x.createdAt, reporter: brief(x.reporter), reported: { ...brief(x.reported), totalReports: n.get(x.reportedId) || 0 } })));
});

r.post('/reports/:id/resolve', async (req, res) => {
  await db.report.update({ where: { id: req.params.id }, data: { status: 'resolved' } });
  res.json({ ok: true });
});

r.get('/verifications', async (_req, res) => {
  const list = await db.user.findMany({ where: { verified: 'pending' }, include: { photos: { orderBy: { position: 'asc' } } }, take: 50 });
  const out = [];
  for (const u of list) {
    let selfie = null;
    if (u.verifySelfie && !u.verifySelfie.includes('..')) {
      const buf = await fs.readFile(path.join(config.uploadDir, u.verifySelfie)).catch(() => null);
      if (buf) selfie = `data:image/jpeg;base64,${buf.toString('base64')}`;
    }
    out.push({ ...brief(u), selfie });
  }
  res.json(out);
});

r.post('/users/:id/verify', async (req, res) => {
  const { approve } = parse(z.object({ approve: z.boolean() }), req.body);
  const u = await db.user.findUnique({ where: { id: req.params.id } });
  if (!u) throw new HttpError(404, 'User not found');
  if (u.verifySelfie) await fs.unlink(path.join(config.uploadDir, u.verifySelfie)).catch(() => {});
  await db.user.update({ where: { id: u.id }, data: { verified: approve ? 'verified' : 'rejected', verifySelfie: null } });
  await notify(u.id, 'verified', { approved: approve }, { title: approve ? 'You are verified' : 'Verification not approved', body: approve ? 'Your blue check is live.' : 'Try again with a clear selfie that matches your photos.' });
  res.json({ ok: true });
});

r.post('/users/:id/ban', async (req, res) => {
  const { banned } = parse(z.object({ banned: z.boolean() }), req.body);
  await db.user.update({ where: { id: req.params.id }, data: { banned } });
  res.json({ ok: true });
});

/* ---------- Black Ops: applications, members and matchmaker introductions ---------- */

const person = (u) => ({ ...brief(u), job: u.job, gender: u.gender, plan: planOf(u).id, planUntil: planOf(u).id === 'free' ? null : u.planUntil });

r.get('/blackops', async (_req, res) => {
  const [apps, members] = await Promise.all([
    db.blackOpsApplication.findMany({ include: { user: { include: { photos: { orderBy: { position: 'asc' } } } } }, orderBy: [{ status: 'desc' }, { createdAt: 'desc' }], take: 100 }),
    db.user.findMany({ where: { plan: 'blackops', planUntil: { gt: new Date() } }, include: { photos: { orderBy: { position: 'asc' } } }, orderBy: { planUntil: 'asc' }, take: 200 }),
  ]);
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const counts = await db.intro.groupBy({ by: ['aId'], where: { createdAt: { gt: weekAgo } }, _count: true });
  const countsB = await db.intro.groupBy({ by: ['bId'], where: { createdAt: { gt: weekAgo } }, _count: true });
  const n = new Map();
  for (const c of counts) n.set(c.aId, (n.get(c.aId) || 0) + c._count);
  for (const c of countsB) n.set(c.bId, (n.get(c.bId) || 0) + c._count);
  res.json({
    applications: apps.map((a) => ({ id: a.id, status: a.status, about: a.about, lookingFor: a.lookingFor, discretion: a.discretion, contact: a.contact, callTime: a.callTime, note: a.note, createdAt: a.createdAt, user: person(a.user) })),
    members: members.map((u) => ({ ...person(u), introsThisWeek: n.get(u.id) || 0 })),
  });
});

r.post('/blackops/:id/decide', async (req, res) => {
  const { approve, note } = parse(z.object({ approve: z.boolean(), note: z.string().trim().max(500).default('') }), req.body);
  const a = await db.blackOpsApplication.findUnique({ where: { id: req.params.id } });
  if (!a) throw new HttpError(404, 'Application not found');
  await db.blackOpsApplication.update({ where: { id: a.id }, data: { status: approve ? 'approved' : 'declined', note, reviewedAt: new Date() } });
  await notify(a.userId, 'blackops', { status: approve ? 'approved' : 'declined' }, { title: approve ? 'You are in: Black Ops' : 'About your Black Ops application', body: approve ? 'Your matchmaker approved you. Start your membership to meet them.' : 'Open the app to read your matchmaker\'s note.', data: { screen: 'membership' } });
  res.json({ ok: true });
});

r.get('/people', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json([]);
  const list = await db.user.findMany({
    where: { banned: false, OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
    include: { photos: { orderBy: { position: 'asc' } } },
    take: 12,
  });
  res.json(list.map(person));
});

r.post('/intros', async (req, res) => {
  const b = parse(z.object({ aId: z.string(), bId: z.string(), noteA: z.string().trim().min(10).max(400), noteB: z.string().trim().min(10).max(400) }), req.body);
  if (b.aId === b.bId) throw new HttpError(400, 'Pick two different people');
  const [a, bb] = await Promise.all([db.user.findUnique({ where: { id: b.aId } }), db.user.findUnique({ where: { id: b.bId } })]);
  if (!a || !bb || a.banned || bb.banned) throw new HttpError(404, 'Person not found');
  // The promise to Black Ops members: introductions are only ever to verified people.
  if (a.verified !== 'verified' || bb.verified !== 'verified') throw new HttpError(400, 'Both people need to be verified before an introduction');
  const blocked = await db.block.findFirst({ where: { OR: [{ blockerId: a.id, blockedId: bb.id }, { blockerId: bb.id, blockedId: a.id }] } });
  if (blocked) throw new HttpError(400, 'One of them has blocked the other');
  const open = await db.intro.findFirst({ where: { status: 'pending', OR: [{ aId: a.id, bId: bb.id }, { aId: bb.id, bId: a.id }] } });
  if (open) throw new HttpError(409, 'They already have an open introduction');
  const intro = await db.intro.create({ data: b });
  for (const u of [a, bb]) await notify(u.id, 'intro', { id: intro.id }, { title: 'Your matchmaker has an introduction', body: 'Someone hand-picked for you. Say yes to meet.', data: { screen: 'intros' } });
  res.status(201).json({ id: intro.id });
});

export default r;
