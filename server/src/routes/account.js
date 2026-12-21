import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { db, auth, parse, signToken, HttpError, ageOf } from '../lib.js';
import { ownProfile } from '../profiles.js';
import { upload, savePhoto, saveSelfie, removeFile } from '../uploads.js';
import { config } from '../config.js';
import { sendMail } from '../mail.js';
import { QUESTIONS, IMPORTANCE, PROMPTS } from '../questions.js';
import { planOf, needPlan, catalog } from '../plans.js';

const r = Router();
const GENDERS = ['woman', 'man', 'nonbinary'];
const withAll = { photos: { orderBy: { position: 'asc' } }, answers: true };

const authLimit = rateLimit({ windowMs: 15 * 60e3, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again in a few minutes.' } });

const Register = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'must be at least 8 characters').max(200),
  name: z.string().trim().min(1).max(40),
  birthdate: z.coerce.date(),
  gender: z.enum(GENDERS),
  interestedIn: z.array(z.enum(GENDERS)).min(1),
});

r.post('/auth/register', authLimit, async (req, res) => {
  const b = parse(Register, req.body);
  if (ageOf(b.birthdate) < 18) throw new HttpError(400, 'You must be 18 or older to join');
  if (await db.user.findUnique({ where: { email: b.email } })) throw new HttpError(409, 'An account with that email already exists');
  const user = await db.user.create({
    data: {
      email: b.email,
      passwordHash: await bcrypt.hash(b.password, 11),
      name: b.name,
      birthdate: b.birthdate,
      gender: b.gender,
      interestedIn: b.interestedIn,
      isAdmin: config.adminEmails.includes(b.email),
      openingMove: 'What would your perfect Saturday look like?',
    },
    include: withAll,
  });
  res.status(201).json({ token: signToken(user), user: ownProfile(user) });
});

r.post('/auth/login', authLimit, async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase(), password: z.string() }), req.body);
  const user = await db.user.findUnique({ where: { email: b.email }, include: withAll });
  if (!user || !(await bcrypt.compare(b.password, user.passwordHash))) throw new HttpError(401, 'Wrong email or password');
  if (user.banned) throw new HttpError(403, 'This account has been suspended');
  res.json({ token: signToken(user), user: ownProfile(user) });
});

// Password reset: a 6-digit code by email, valid 30 minutes, 5 tries. The reply never says whether the email exists.
r.post('/auth/forgot', authLimit, async (req, res) => {
  const { email } = parse(z.object({ email: z.string().trim().toLowerCase().email() }), req.body);
  const user = await db.user.findUnique({ where: { email } });
  if (user && !user.banned) {
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    await db.user.update({ where: { id: user.id }, data: { resetCodeHash: await bcrypt.hash(code, 10), resetExpires: new Date(Date.now() + 30 * 60e3), resetTries: 0 } });
    await sendMail(email, 'Your Perfect Matchup reset code', `Hi ${user.name},\n\nYour code to reset your Perfect Matchup password is ${code}. It expires in 30 minutes.\n\nIf you did not ask for this, you can ignore this email.`).catch((e) => console.error('[mail]', e.message));
  }
  res.json({ ok: true });
});

r.post('/auth/reset', authLimit, async (req, res) => {
  const b = parse(z.object({ email: z.string().trim().toLowerCase().email(), code: z.string().trim().length(6), password: z.string().min(8, 'must be at least 8 characters').max(200) }), req.body);
  const user = await db.user.findUnique({ where: { email: b.email }, include: withAll });
  const fail = () => new HttpError(400, 'That code is wrong or has expired. Request a new one.');
  if (!user || !user.resetCodeHash || !user.resetExpires || user.resetExpires < new Date() || user.resetTries >= 5) throw fail();
  if (!(await bcrypt.compare(b.code, user.resetCodeHash))) {
    await db.user.update({ where: { id: user.id }, data: { resetTries: { increment: 1 } } });
    throw fail();
  }
  const updated = await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(b.password, 11), resetCodeHash: null, resetExpires: null, resetTries: 0 }, include: withAll });
  res.json({ token: signToken(updated), user: ownProfile(updated) });
});

r.get('/meta', (_req, res) => {
  res.json({ questions: QUESTIONS, importance: IMPORTANCE, prompts: PROMPTS, limits: config.limits, plans: catalog() });
});

r.get('/me', auth, (req, res) => res.json(ownProfile(req.user)));

const Profile = z.object({
  name: z.string().trim().min(1).max(40),
  bio: z.string().max(500),
  job: z.string().max(60),
  tags: z.array(z.string().trim().min(1).max(24)).max(8),
  prompts: z.array(z.object({ q: z.string().max(80), a: z.string().trim().min(1).max(200) })).max(3),
  openingMove: z.string().max(140),
  mode: z.enum(['date', 'friends']),
  incognito: z.boolean(),
  blurPhotos: z.boolean(),
  quietPush: z.boolean(),
  verifiedOnly: z.boolean(),
  interestedIn: z.array(z.enum(GENDERS)).min(1),
  maxDistanceKm: z.number().int().min(1).max(500),
  ageMin: z.number().int().min(18).max(99),
  ageMax: z.number().int().min(18).max(99),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
}).partial();

r.patch('/me', auth, async (req, res) => {
  const data = parse(Profile, req.body);
  if (data.ageMin && data.ageMax && data.ageMin > data.ageMax) throw new HttpError(400, 'Minimum age must be below maximum age');
  if (data.incognito) needPlan(req.user, (p) => p.incognito, 'Incognito is part of Plus: only people you like can see you.');
  if (data.blurPhotos || data.quietPush || data.verifiedOnly) needPlan(req.user, (p) => p.discretion, 'Discretion settings are part of Black Ops.', 'blackops');
  // Store location at about 1 km precision so exact homes are never kept.
  if (data.lat != null) data.lat = Math.round(data.lat * 100) / 100;
  if (data.lng != null) data.lng = Math.round(data.lng * 100) / 100;
  const user = await db.user.update({ where: { id: req.user.id }, data, include: withAll });
  res.json(ownProfile(user));
});

r.delete('/me', auth, async (req, res) => {
  for (const p of req.user.photos) {
    await removeFile(p.url);
    await removeFile(p.blurUrl);
  }
  await db.$transaction([
    db.block.deleteMany({ where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] } }),
    db.reveal.deleteMany({ where: { OR: [{ userId: req.user.id }, { revealedId: req.user.id }] } }),
    db.dailyUsage.deleteMany({ where: { userId: req.user.id } }),
    db.user.delete({ where: { id: req.user.id } }),
  ]);
  res.json({ ok: true });
});

r.post('/me/photos', auth, upload.single('photo'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a photo to upload');
  if (req.user.photos.length >= config.limits.maxPhotos) throw new HttpError(400, `You can have up to ${config.limits.maxPhotos} photos`);
  const saved = await savePhoto(req.file.buffer);
  await db.photo.create({ data: { userId: req.user.id, ...saved, position: req.user.photos.length } });
  const user = await db.user.findUnique({ where: { id: req.user.id }, include: withAll });
  res.status(201).json(ownProfile(user));
});

r.delete('/me/photos/:id', auth, async (req, res) => {
  const p = req.user.photos.find((x) => x.id === req.params.id);
  if (!p) throw new HttpError(404, 'Photo not found');
  await db.photo.delete({ where: { id: p.id } });
  await removeFile(p.url);
  await removeFile(p.blurUrl);
  const rest = req.user.photos.filter((x) => x.id !== p.id);
  await db.$transaction(rest.map((x, i) => db.photo.update({ where: { id: x.id }, data: { position: i } })));
  const user = await db.user.findUnique({ where: { id: req.user.id }, include: withAll });
  res.json(ownProfile(user));
});

r.put('/me/photos/order', auth, async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(z.string()) }), req.body);
  const mine = new Set(req.user.photos.map((p) => p.id));
  if (ids.length !== mine.size || !ids.every((id) => mine.has(id))) throw new HttpError(400, 'Send every photo id exactly once');
  await db.$transaction(ids.map((id, i) => db.photo.update({ where: { id }, data: { position: i } })));
  const user = await db.user.findUnique({ where: { id: req.user.id }, include: withAll });
  res.json(ownProfile(user));
});

r.post('/me/verify', auth, upload.single('selfie'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Take a selfie to verify');
  if (!req.user.photos.length) throw new HttpError(400, 'Add a profile photo before verifying');
  const rel = await saveSelfie(req.file.buffer);
  const user = await db.user.update({ where: { id: req.user.id }, data: { verified: 'pending', verifySelfie: rel }, include: withAll });
  res.json(ownProfile(user));
});

r.post('/me/push-token', auth, async (req, res) => {
  const { token } = parse(z.object({ token: z.string().max(200).nullable() }), req.body);
  await db.user.update({ where: { id: req.user.id }, data: { pushToken: token } });
  res.json({ ok: true });
});

r.post('/me/boost', auth, async (req, res) => {
  const now = Date.now();
  if (req.user.boostedUntil && req.user.boostedUntil.getTime() > now) throw new HttpError(400, 'You are already boosted');
  const plan = planOf(req.user);
  needPlan(req.user, (p) => p.boostsPerMonth > 0, 'Boosts come with Plus: one a month, four with Black Ops.');
  const d = new Date();
  const used = await db.boostLog.count({ where: { userId: req.user.id, createdAt: { gte: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)) } } });
  if (used >= plan.boostsPerMonth) {
    if (plan.id === 'plus') needPlan(req.user, () => false, 'You have used this month\'s Boost. Black Ops includes four a month.', 'blackops');
    throw new HttpError(429, 'You have used this month\'s Boosts. They refill on the 1st.');
  }
  await db.boostLog.create({ data: { userId: req.user.id } });
  const user = await db.user.update({ where: { id: req.user.id }, data: { boostedUntil: new Date(now + config.limits.boostMinutes * 60e3) }, include: withAll });
  res.json(ownProfile(user));
});

const AnswerBody = z.object({
  answer: z.number().int().min(0),
  accepted: z.array(z.number().int().min(0)).min(1),
  importance: z.number().int().refine((n) => IMPORTANCE.includes(n), 'must be 1, 10 or 50'),
});

r.put('/answers/:qid', auth, async (req, res) => {
  const q = QUESTIONS.find((x) => x.id === Number(req.params.qid));
  if (!q) throw new HttpError(404, 'Unknown question');
  const b = parse(AnswerBody, req.body);
  const n = q.options.length;
  if (b.answer >= n || b.accepted.some((a) => a >= n)) throw new HttpError(400, 'Answer is out of range');
  const accepted = [...new Set(b.accepted)].sort();
  await db.answer.upsert({
    where: { userId_questionId: { userId: req.user.id, questionId: q.id } },
    create: { userId: req.user.id, questionId: q.id, answer: b.answer, accepted, importance: b.importance },
    update: { answer: b.answer, accepted, importance: b.importance },
  });
  const user = await db.user.findUnique({ where: { id: req.user.id }, include: withAll });
  res.json(ownProfile(user));
});

export default r;
