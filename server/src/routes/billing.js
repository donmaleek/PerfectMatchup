// Memberships and payments (Paystack: M-Pesa and cards), the Black Ops application, and matchmaker introductions.
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, auth, parse, HttpError, ageOf, pair } from '../lib.js';
import { config } from '../config.js';
import { notify } from '../realtime.js';
import { sendMail } from '../mail.js';
import { ownProfile, compatibility } from '../profiles.js';
import { PLANS, PRICES, CURRENCIES, PERIOD_DAYS, planOf, catalog } from '../plans.js';
import * as paystack from '../paystack.js';
import { matchSummary, matchInclude } from './matches.js';

const r = Router();
const withAll = { photos: { orderBy: { position: 'asc' } }, answers: true };
const DAY = 864e5;
const RANK = { free: 0, plus: 1, blackops: 2 };

const payOut = (p) => ({ reference: p.reference, plan: p.plan, planName: PLANS[p.plan]?.name, amount: p.amount, currency: p.currency, status: p.status, channel: p.channel, renewal: p.renewal, at: p.paidAt || p.createdAt });
const appOut = (a) => (a ? { status: a.status, note: a.note, createdAt: a.createdAt, reviewedAt: a.reviewedAt, answers: { about: a.about, lookingFor: a.lookingFor, discretion: a.discretion, contact: a.contact, callTime: a.callTime } } : null);
const origin = (req) => `${req.protocol}://${req.get('host')}`;

/**
 * Mark a payment paid and extend the membership. Safe to call more than once for the same payment
 * (verify, webhook and the return page can all race): only the first call changes anything.
 */
export async function activate(reference, tx) {
  const pay = await db.payment.findUnique({ where: { reference } });
  if (!pay || pay.status === 'success') return pay;
  if (tx.amount !== pay.amount || tx.currency !== pay.currency) {
    await db.payment.updateMany({ where: { id: pay.id, status: 'pending' }, data: { status: 'failed' } });
    console.warn('[billing] amount or currency mismatch for', reference);
    return null;
  }
  const claimed = await db.payment.updateMany({ where: { id: pay.id, status: 'pending' }, data: { status: 'success', paidAt: new Date(), channel: tx.channel || null } });
  if (!claimed.count) return db.payment.findUnique({ where: { reference } });

  const user = await db.user.findUnique({ where: { id: pay.userId } });
  const now = Date.now();
  const current = planOf(user);
  const left = current.id !== 'free' ? Math.max(0, new Date(user.planUntil).getTime() - now) : 0;
  let base = now;
  if (current.id === pay.plan) base = now + left; // renewing: add on top
  else if (left && PRICES[current.id] && PRICES[pay.plan]) {
    // Upgrading mid-month: the unused part of the old plan becomes time on the new one, at its value.
    const from = PRICES[current.id][pay.currency] || 0;
    const to = PRICES[pay.plan][pay.currency] || 1;
    base = now + Math.round((left * from) / to);
  }
  const card = tx.authorization && tx.authorization.reusable && tx.authorization.channel === 'card' ? tx.authorization.authorization_code : null;
  const updated = await db.user.update({
    where: { id: user.id },
    data: {
      plan: pay.plan,
      planUntil: new Date(base + pay.periodDays * DAY),
      planCurrency: pay.currency,
      ...(card ? { payAuth: card, autoRenew: pay.renewal ? user.autoRenew : true } : {}),
    },
    include: withAll,
  });
  await notify(user.id, 'membership', ownProfile(updated), pay.renewal ? null : { title: `Welcome to ${PLANS[pay.plan].name}`, body: 'Your membership is active.' });
  return db.payment.findUnique({ where: { reference } });
}

async function confirm(reference) {
  const pay = await db.payment.findUnique({ where: { reference } });
  if (!pay || pay.status !== 'pending' || config.paystack.testCheckout) return pay;
  const tx = await paystack.verify(reference).catch((e) => { console.warn('[billing] verify failed', e.message); return null; });
  if (!tx) return pay;
  if (tx.status === 'success') return (await activate(reference, tx)) || pay;
  if (['failed', 'reversed', 'abandoned'].includes(tx.status) && Date.now() - pay.createdAt.getTime() > 30 * 60e3) {
    await db.payment.updateMany({ where: { id: pay.id, status: 'pending' }, data: { status: 'failed' } });
  }
  return db.payment.findUnique({ where: { reference } });
}

/* ---------------- membership ---------------- */

r.get('/billing', auth, async (req, res) => {
  const [payments, application] = await Promise.all([
    db.payment.findMany({ where: { userId: req.user.id, status: { not: 'pending' } }, orderBy: { createdAt: 'desc' }, take: 12 }),
    db.blackOpsApplication.findUnique({ where: { userId: req.user.id } }),
  ]);
  res.json({
    plans: catalog(),
    currencies: CURRENCIES,
    me: ownProfile(req.user),
    canAutoRenew: !!req.user.payAuth,
    payments: payments.map(payOut),
    application: appOut(application),
    testMode: config.paystack.testCheckout,
  });
});

r.post('/billing/checkout', auth, async (req, res) => {
  const b = parse(z.object({ plan: z.enum(['plus', 'blackops']), currency: z.enum(CURRENCIES), platform: z.enum(['web', 'native']).default('web') }), req.body);
  if (!config.paystack.secret && !config.paystack.testCheckout) throw new HttpError(503, 'Payments are not switched on yet. Please try again soon.');
  const current = planOf(req.user);
  if (RANK[current.id] > RANK[b.plan]) throw new HttpError(400, `You already have ${current.name} until ${new Date(req.user.planUntil).toDateString()}.`);
  if (b.plan === 'blackops') {
    const a = await db.blackOpsApplication.findUnique({ where: { userId: req.user.id } });
    if (current.id !== 'blackops' && a?.status !== 'approved') throw new HttpError(403, 'Black Ops is by application. Apply first and your matchmaker will be in touch.');
  }
  const amount = PRICES[b.plan][b.currency];
  const reference = `pmu_${crypto.randomBytes(12).toString('hex')}`;
  await db.payment.create({ data: { userId: req.user.id, reference, plan: b.plan, amount, currency: b.currency, periodDays: PERIOD_DAYS } });
  // The web app comes back to its Membership screen; the phone apps come back through a small page that reopens them.
  const callbackUrl = b.platform === 'web' ? `${config.appUrl}/membership?ref=${reference}` : `${origin(req)}/api/billing/done?ref=${reference}`;
  if (config.paystack.testCheckout) {
    return res.json({ reference, url: `${origin(req)}/api/billing/test/${reference}?next=${encodeURIComponent(callbackUrl)}`, testMode: true });
  }
  const data = await paystack.initialize({ email: req.user.email, amount, currency: b.currency, reference, callbackUrl, metadata: { userId: req.user.id, plan: b.plan } });
  res.json({ reference, url: data.authorization_url });
});

r.get('/billing/verify/:ref', auth, async (req, res) => {
  const pay = await db.payment.findUnique({ where: { reference: req.params.ref } });
  if (!pay || pay.userId !== req.user.id) throw new HttpError(404, 'Payment not found');
  const after = await confirm(pay.reference);
  const me = await db.user.findUnique({ where: { id: req.user.id }, include: withAll });
  res.json({ payment: payOut(after), me: ownProfile(me) });
});

r.post('/billing/auto-renew', auth, async (req, res) => {
  const { on } = parse(z.object({ on: z.boolean() }), req.body);
  if (on && !req.user.payAuth) throw new HttpError(400, 'Automatic renewal needs a card. Pay once by card to switch it on.');
  const me = await db.user.update({ where: { id: req.user.id }, data: { autoRenew: on }, include: withAll });
  res.json(ownProfile(me));
});

// Paystack calls this after every successful charge. Body is raw (see index.js) so the signature can be checked.
r.post('/billing/webhook', async (req, res) => {
  if (!paystack.validSignature(req.body, req.get('x-paystack-signature'))) return res.status(401).end();
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).end(); }
  if (event.event === 'charge.success' && event.data?.reference) {
    // Trust the verify call, not the webhook body alone.
    await confirm(event.data.reference).catch((e) => console.error('[billing] webhook', e.message));
  }
  res.sendStatus(200);
});

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#14030B;color:#FFF5F8;font:16px/1.5 system-ui,sans-serif}main{max-width:420px;padding:32px;text-align:center}
h1{font-size:26px;margin:0 0 8px}p{color:#C3A2B0}a,button{display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:15px;border:0;border-radius:99px;font:700 16px system-ui;text-decoration:none;cursor:pointer}
.go{background:#D81B4F;color:#fff}.alt{background:#2E0F21;color:#FFF5F8}.tag{display:inline-block;padding:4px 10px;border-radius:99px;background:#FFC83D;color:#3B2600;font-weight:700;font-size:12px;letter-spacing:.06em}</style></head><body><main>${body}</main></body></html>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Where the phone apps' checkout lands: confirm, then offer to reopen the app.
r.get('/billing/done', async (req, res) => {
  const ref = String(req.query.ref || '');
  const pay = ref ? await confirm(ref).catch(() => null) : null;
  const ok = pay?.status === 'success';
  res.type('html').send(page('Perfect Matchup', `<h1>${ok ? 'Payment received' : 'Almost there'}</h1><p>${ok ? `Your ${esc(PLANS[pay.plan].name)} membership is active.` : 'We are still confirming your payment. Go back to the app and it will update in a moment.'}</p><a class="go" href="perfectmatchup://membership?ref=${esc(ref)}">Back to Perfect Matchup</a>`));
});

/* ---- pretend checkout for development (only when no Paystack key is set, never in production) ---- */
const testOnly = (_req, _res, next) => { if (!config.paystack.testCheckout) throw new HttpError(404, 'Not found'); next(); };
const safeNext = (n) => (typeof n === 'string' && (n.startsWith(config.appUrl + '/') || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(n)) ? n : config.appUrl);

r.get('/billing/test/:ref', testOnly, async (req, res) => {
  const pay = await db.payment.findUnique({ where: { reference: req.params.ref } });
  if (!pay) throw new HttpError(404, 'Payment not found');
  const amount = `${pay.currency} ${(pay.amount / 100).toLocaleString('en-US', { minimumFractionDigits: pay.currency === 'KES' ? 0 : 2 })}`;
  const next = esc(safeNext(req.query.next));
  const btn = (channel, label, cls) => `<form method="post" action="/api/billing/test/${esc(pay.reference)}"><input type="hidden" name="next" value="${next}"><input type="hidden" name="channel" value="${channel}"><button class="${cls}">${label}</button></form>`;
  // The test page posts back here and then returns to the app on another port, so form-action must allow that.
  res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action *");
  res.type('html').send(page('Test checkout', `<span class="tag">TEST MODE · NO MONEY MOVES</span><h1>${esc(PLANS[pay.plan].name)}</h1><p>${amount} for ${pay.periodDays} days.<br>This stands in for Paystack until a key is set.</p>
${pay.currency === 'KES' ? btn('mobile_money', 'Pay with M-Pesa (test)', 'go') : ''}${btn('card', 'Pay with card (test)', pay.currency === 'KES' ? 'alt' : 'go')}${btn('cancel', 'Cancel', 'alt')}`));
});

r.post('/billing/test/:ref', testOnly, async (req, res) => {
  const body = await new Promise((ok) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => ok(new URLSearchParams(s))); });
  const pay = await db.payment.findUnique({ where: { reference: req.params.ref } });
  if (!pay) throw new HttpError(404, 'Payment not found');
  const channel = body.get('channel');
  if (channel === 'cancel') await db.payment.updateMany({ where: { id: pay.id, status: 'pending' }, data: { status: 'failed' } });
  else await activate(pay.reference, { amount: pay.amount, currency: pay.currency, channel: channel === 'card' ? 'card' : 'mobile_money', authorization: channel === 'card' ? { reusable: true, channel: 'card', authorization_code: `AUTH_test_${pay.reference.slice(-8)}` } : null });
  res.redirect(303, safeNext(body.get('next')));
});

/* ---------------- Black Ops application ---------------- */

const Apply = z.object({
  about: z.string().trim().min(20, 'tell us a little more (20 characters or more)').max(800),
  lookingFor: z.string().trim().min(10, 'tell us a little more').max(800),
  discretion: z.string().trim().max(500).default(''),
  contact: z.string().trim().min(7, 'add a phone or WhatsApp number').max(60),
  callTime: z.string().trim().max(80).default(''),
});

r.post('/blackops/apply', auth, async (req, res) => {
  const b = parse(Apply, req.body);
  const prev = await db.blackOpsApplication.findUnique({ where: { userId: req.user.id } });
  if (prev?.status === 'approved') throw new HttpError(400, 'You are already approved for Black Ops.');
  const a = await db.blackOpsApplication.upsert({
    where: { userId: req.user.id },
    create: { userId: req.user.id, ...b },
    update: { ...b, status: 'pending', note: '', reviewedAt: null, createdAt: new Date() },
  });
  res.json({ application: appOut(a) });
});

/* ---------------- matchmaker introductions ---------------- */

function introFor(i, me) {
  const mine = i.aId === me.id;
  const other = mine ? i.b : i.a;
  const my = mine ? i.aSays : i.bSays;
  const theirs = mine ? i.bSays : i.aSays;
  const open = i.status === 'matched';
  return {
    id: i.id,
    status: i.status,
    note: mine ? i.noteA : i.noteB,
    mySay: my,
    waitingOnThem: my === 'yes' && !theirs && i.status === 'pending',
    matchId: open ? i.matchId : null,
    createdAt: i.createdAt,
    person: {
      id: open ? other.id : null,
      name: other.name.split(' ')[0],
      age: ageOf(other.birthdate),
      job: other.job,
      verified: other.verified === 'verified',
      compat: compatibility(me.answers || [], other.answers || []),
      photo: other.photos[0] ? (open ? other.photos[0].url : other.photos[0].blurUrl) : null,
    },
  };
}

r.get('/intros', auth, async (req, res) => {
  const list = await db.intro.findMany({
    where: { OR: [{ aId: req.user.id }, { bId: req.user.id }], status: { not: 'declined' } },
    include: { a: { include: withAll }, b: { include: withAll } },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  res.json(list.map((i) => introFor(i, req.user)));
});

r.post('/intros/:id/answer', auth, async (req, res) => {
  const { yes } = parse(z.object({ yes: z.boolean() }), req.body);
  const i = await db.intro.findUnique({ where: { id: req.params.id } });
  if (!i || (i.aId !== req.user.id && i.bId !== req.user.id)) throw new HttpError(404, 'Introduction not found');
  if (i.status !== 'pending') throw new HttpError(400, 'This introduction is already settled');
  const side = i.aId === req.user.id ? 'aSays' : 'bSays';
  const upd = await db.intro.update({ where: { id: i.id }, data: { [side]: yes ? 'yes' : 'no', ...(yes ? {} : { status: 'declined' }) } });
  if (upd.aSays === 'yes' && upd.bSays === 'yes') {
    // Both said yes: a match with no 24-hour clock, because the matchmaker already did the work.
    const [a, b] = pair(upd.aId, upd.bId);
    const m = await db.match.upsert({
      where: { userAId_userBId: { userAId: a, userBId: b } },
      create: { userAId: a, userBId: b, expiresAt: null, videoRoom: crypto.randomBytes(12).toString('hex') },
      update: { unmatchedAt: null, expiresAt: null },
    });
    await db.intro.update({ where: { id: i.id }, data: { status: 'matched', matchId: m.id } });
    const full = await db.match.findUnique({ where: { id: m.id }, include: matchInclude });
    const [ua, ub] = await Promise.all([db.user.findUnique({ where: { id: upd.aId }, include: withAll }), db.user.findUnique({ where: { id: upd.bId }, include: withAll })]);
    for (const u of [ua, ub]) await notify(u.id, 'match', await matchSummary(full, u), { title: 'Your introduction said yes', body: 'You can talk now.', data: { matchId: m.id } });
  }
  const fresh = await db.intro.findUnique({ where: { id: i.id }, include: { a: { include: withAll }, b: { include: withAll } } });
  res.json(introFor(fresh, req.user));
});

/* ---------------- renewals and reminders ---------------- */

const money = (amount, currency) => `${currency} ${(amount / 100).toLocaleString('en-US', { minimumFractionDigits: currency === 'KES' ? 0 : 2 })}`;

async function renewalSweep() {
  const now = Date.now();
  // 1. Saved cards: charge when the membership has less than 12 hours left, at most once a day, for up to 3 days after it ends.
  const due = await db.user.findMany({
    where: { autoRenew: true, payAuth: { not: null }, plan: { not: 'free' }, planUntil: { lt: new Date(now + 12 * 3600e3), gt: new Date(now - 3 * DAY) } },
    take: 200,
  });
  for (const u of due) {
    if (config.paystack.testCheckout || !config.paystack.secret) break;
    const recent = await db.payment.findFirst({ where: { userId: u.id, renewal: true, createdAt: { gt: new Date(now - 20 * 3600e3) } } });
    if (recent) continue;
    const currency = u.planCurrency || 'KES';
    const amount = PRICES[u.plan]?.[currency];
    if (!amount) continue;
    const reference = `pmu_r_${crypto.randomBytes(10).toString('hex')}`;
    await db.payment.create({ data: { userId: u.id, reference, plan: u.plan, amount, currency, renewal: true } });
    try {
      const tx = await paystack.chargeAuthorization({ authorizationCode: u.payAuth, email: u.email, amount, currency, reference });
      if (tx.status === 'success') await activate(reference, tx);
      else if (tx.status === 'failed') await db.payment.update({ where: { reference }, data: { status: 'failed' } });
    } catch (e) {
      console.warn('[billing] renewal failed for', u.id, e.message);
      await db.payment.update({ where: { reference }, data: { status: 'failed' } });
    }
  }
  // 2. Everyone else (M-Pesa, or auto-renew off): a reminder three days before the end.
  const soon = await db.user.findMany({
    where: { plan: { not: 'free' }, planUntil: { gt: new Date(now), lt: new Date(now + 3 * DAY) }, OR: [{ autoRenew: false }, { payAuth: null }] },
    take: 500,
  });
  for (const u of soon) {
    if (u.remindedFor && u.remindedFor.getTime() === u.planUntil.getTime()) continue;
    await db.user.update({ where: { id: u.id }, data: { remindedFor: u.planUntil } });
    const name = PLANS[u.plan]?.name || 'membership';
    const price = PRICES[u.plan]?.[u.planCurrency || 'KES'];
    await notify(u.id, 'membership:ending', { plan: u.plan, until: u.planUntil }, { title: `Your ${name} ends soon`, body: 'Renew in a tap with M-Pesa or card.', data: { screen: 'membership' } });
    await sendMail(u.email, `Your Perfect Matchup ${name} ends on ${u.planUntil.toDateString()}`,
      `Hi ${u.name},\n\nYour ${name} membership ends on ${u.planUntil.toDateString()}.${price ? ` Renewing costs ${money(price, u.planCurrency || 'KES')} for 30 days.` : ''}\n\nRenew from Profile > Membership in the app: ${config.appUrl}/membership\n\nIf you would rather stop, you do not need to do anything.`).catch(() => {});
  }
}

export function startBillingJobs() {
  const run = () => renewalSweep().catch((e) => console.error('[billing] sweep', e.message));
  setTimeout(run, 60e3).unref();
  setInterval(run, 3600e3).unref();
}

export default r;
