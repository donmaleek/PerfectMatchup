// End-to-end API check: node scripts/smoke.js [baseUrl]
// Creates two throwaway accounts, matches them, chats over REST and sockets, then deletes them.
import { io } from 'socket.io-client';
import sharp from 'sharp';

const BASE = (process.argv[2] || process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
let failures = 0;
const ok = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failures++; };

async function call(token, method, path, body, form) {
  const res = await fetch(BASE + '/api' + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const stamp = Date.now();
const png = await sharp({ create: { width: 600, height: 800, channels: 3, background: '#d81b4f' } }).png().toBuffer();
async function makeUser(name, gender, want) {
  const r = await call(null, 'POST', '/auth/register', { email: `${name}.${stamp}@smoke.test`, password: 'smoketest123', name, birthdate: '1995-05-05', gender, interestedIn: [want] });
  ok(r.status === 201, `register ${name}`);
  const t = r.data.token;
  const f = new FormData();
  f.append('photo', new Blob([png], { type: 'image/png' }), 'p.png');
  const up = await call(t, 'POST', '/me/photos', null, f);
  ok(up.status === 201 && up.data.photos.length === 1, `upload photo for ${name}`);
  const pr = await call(t, 'PATCH', '/me', { prompts: [{ q: 'Typical Sunday', a: 'Pancakes and a long walk.' }], tags: ['Hiking'], mode: 'friends' });
  ok(pr.status === 200, `update profile for ${name}`);
  return { t, id: r.data.user.id };
}

ok((await fetch(BASE + '/api/health')).ok, 'health check');
const young = await call(null, 'POST', '/auth/register', { email: `kid.${stamp}@smoke.test`, password: 'smoketest123', name: 'Kid', birthdate: new Date().toISOString().slice(0, 10), gender: 'man', interestedIn: ['woman'] });
ok(young.status === 400, 'under-18 sign-up is refused');

const a = await makeUser('Ava', 'woman', 'man');
const b = await makeUser('Ben', 'man', 'woman');
ok((await call(a.t, 'POST', '/auth/login', { email: `ava.${stamp}@smoke.test`, password: 'wrong' })).status === 401, 'wrong password refused');
ok((await call(null, 'POST', '/auth/forgot', { email: `ava.${stamp}@smoke.test` })).status === 200, 'forgot password accepted');
ok((await call(null, 'POST', '/auth/forgot', { email: `nobody.${stamp}@smoke.test` })).status === 200, 'forgot password does not reveal unknown emails');
ok((await call(null, 'POST', '/auth/reset', { email: `ava.${stamp}@smoke.test`, code: '000000', password: 'newpassword1' })).status === 400, 'wrong reset code refused');

const meta = await call(a.t, 'GET', '/meta');
ok(meta.data.questions?.length >= 8, 'questions load');
for (const q of meta.data.questions.slice(0, 4)) {
  await call(a.t, 'PUT', `/answers/${q.id}`, { answer: 0, accepted: [0, 1], importance: 10 });
  await call(b.t, 'PUT', `/answers/${q.id}`, { answer: 0, accepted: [0], importance: 50 });
}

const feedA = await call(a.t, 'GET', '/discover');
const benCard = feedA.data.find?.((c) => c.id === b.id);
ok(!!benCard, 'Ben appears in Ava\'s discover feed');
ok(benCard && benCard.compat > 50, `compatibility computed (${benCard?.compat}%)`);
ok(benCard && !('email' in benCard) && !('lat' in benCard), 'feed hides email and location');

const sockB = io(BASE, { auth: { token: b.t }, transports: ['websocket'] });
const events = [];
sockB.onAny((e, p) => events.push([e, p]));
await new Promise((r) => sockB.on('connect', r));

const like = await call(a.t, 'POST', '/swipes', { toId: b.id, kind: 'like', promptIndex: 0, comment: 'Pancakes are the correct answer.' });
ok(like.status === 200 && like.data.match === null, 'Ava likes Ben with a comment (no match yet)');
const likes = await call(b.t, 'GET', '/likes');
ok(likes.data.likes?.length === 1 && !likes.data.likes[0].revealed && !likes.data.likes[0].profile, 'Ben sees a blurred like');
const rev = await call(b.t, 'POST', `/likes/${likes.data.likes[0].key}/reveal`);
ok(rev.data.id === a.id, 'reveal shows Ava');

const back = await call(b.t, 'POST', '/swipes', { toId: a.id, kind: 'like' });
ok(!!back.data.match, 'like back creates a match');
const matchId = back.data.match?.id;
ok(back.data.match?.expiresAt === null, 'comment counts as first move, so no expiry');

const msgs = await call(b.t, 'GET', `/matches/${matchId}/messages`);
ok(msgs.data[0]?.kind === 'comment' && msgs.data[0].meta?.prompt === 'Typical Sunday', 'comment arrives as the first chat message');

await call(b.t, 'POST', `/matches/${matchId}/messages`, { body: 'Ha, agreed. Hi Ava!' });
const sent = await call(a.t, 'POST', `/matches/${matchId}/messages`, { body: 'Hi Ben!' });
ok(sent.status === 201, 'send message');
await new Promise((r) => setTimeout(r, 300));
ok(events.some(([e, p]) => e === 'message' && p.body === 'Hi Ben!'), 'Ben receives the message live over the socket');

const ideas = await call(a.t, 'GET', `/matches/${matchId}/date-ideas`);
ok(ideas.data.length >= 3, 'date ideas suggested');
const plan = await call(a.t, 'POST', `/matches/${matchId}/plan`, { title: ideas.data[0].title });
const acc = await call(b.t, 'POST', `/messages/${plan.data.id}/plan-response`, { accept: true });
ok(acc.data.meta?.status === 'accepted', 'Ben accepts the date plan');

await call(a.t, 'POST', `/matches/${matchId}/game`, { picks: [0, 0, 1, 1, 0] });
const g = await call(b.t, 'POST', `/matches/${matchId}/game`, { picks: [0, 1, 1, 1, 1] });
ok(g.data.meta?.status === 'done' && g.data.meta.agree === 3, 'This or That scores 3 of 5');

const list = await call(a.t, 'GET', '/matches');
ok(list.data[0]?.datePlanned === true, 'match shows a planned date');
ok((await call(a.t, 'POST', `/matches/${matchId}/feedback`, { rating: 1 })).status === 200, 'date feedback saved');

// Memberships: free limits, then buying Plus through the checkout (the test checkout when no Paystack key is set).
const freeBoost = await call(a.t, 'POST', '/me/boost');
ok(freeBoost.status === 402 && freeBoost.data.upgrade === 'plus', 'Boost asks free members to upgrade');
ok((await call(a.t, 'PATCH', '/me', { incognito: true })).status === 402, 'Incognito needs Plus');
ok((await call(a.t, 'POST', '/billing/checkout', { plan: 'blackops', currency: 'KES' })).status === 403, 'Black Ops needs an approved application');
ok((await call(a.t, 'POST', '/blackops/apply', { about: 'Busy architect in Nairobi who loves hiking.', lookingFor: 'Someone kind and curious.', contact: '+254700000000' })).data.application?.status === 'pending', 'Black Ops application received');
const billing = await call(a.t, 'GET', '/billing');
ok(billing.data.plans?.length === 3 && billing.data.me.membership.plan === 'free', 'billing lists plans and the free membership');
if (billing.data.testMode) {
  const co = await call(a.t, 'POST', '/billing/checkout', { plan: 'plus', currency: 'KES' });
  ok(co.status === 200 && co.data.url.includes('/api/billing/test/'), 'checkout opens');
  const paid = await fetch(`${BASE}/api/billing/test/${co.data.reference}`, { method: 'POST', body: new URLSearchParams({ channel: 'mobile_money', next: 'http://localhost:8081/membership' }), redirect: 'manual' });
  ok(paid.status === 303, 'test payment returns to the app');
  const v = await call(a.t, 'GET', `/billing/verify/${co.data.reference}`);
  ok(v.data.payment?.status === 'success' && v.data.me.membership.plan === 'plus' && v.data.payment.amount === 99900, 'Plus is active after paying KES 999');
  ok((await call(a.t, 'PATCH', '/me', { incognito: true })).data.incognito === true, 'Incognito works with Plus');
  await call(a.t, 'PATCH', '/me', { incognito: false });
  ok((await call(a.t, 'POST', '/me/boost')).data.boostedUntil != null, 'boost with Plus');
  const second = await call(a.t, 'POST', '/me/boost');
  ok(second.status === 400 || second.status === 402, 'only one Boost at a time and a month with Plus');
  ok((await call(a.t, 'GET', '/billing')).data.payments?.[0]?.status === 'success', 'receipt listed');
} else {
  console.log('SKIP  paying (a real Paystack key is set)');
}
ok((await call(null, 'POST', '/billing/webhook', { event: 'charge.success', data: { reference: 'x' } })).status === 401, 'unsigned webhook refused');
ok((await call(a.t, 'POST', '/reports', { userId: b.id, reason: 'other', details: 'smoke test' })).status === 201, 'report also blocks');
ok((await call(a.t, 'GET', '/matches')).data.length === 0, 'blocked match disappears');
ok((await call(b.t, 'GET', `/profiles/${a.id}`)).status === 404, 'blocked profile is hidden');

sockB.close();
ok((await call(a.t, 'DELETE', '/me')).status === 200, 'delete Ava\'s account');
ok((await call(b.t, 'DELETE', '/me')).status === 200, 'delete Ben\'s account');
ok((await call(a.t, 'GET', '/me')).status === 401, 'deleted account can no longer sign in');

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
