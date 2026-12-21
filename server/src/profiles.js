import { ageOf, distanceKm } from './lib.js';
import { blursPhotos, catalog, planOf } from './plans.js';

/**
 * OkCupid-style match percentage. For each question both people answered, each side earns the
 * weight they gave it when the other person's answer is one they accept. The score is the
 * geometric mean of both satisfaction rates. Returns null when there is nothing to compare.
 */
export function compatibility(meAnswers, themAnswers) {
  const theirs = new Map(themAnswers.map((a) => [a.questionId, a]));
  let mine = 0, minePossible = 0, their = 0, theirPossible = 0, shared = 0;
  for (const a of meAnswers) {
    const b = theirs.get(a.questionId);
    if (!b) continue;
    shared++;
    minePossible += a.importance;
    if (a.accepted.includes(b.answer)) mine += a.importance;
    theirPossible += b.importance;
    if (b.accepted.includes(a.answer)) their += b.importance;
  }
  if (!shared || !minePossible || !theirPossible) return null;
  // With few shared answers, pull the score toward the middle so it is not overconfident.
  const raw = Math.sqrt((mine / minePossible) * (their / theirPossible));
  const margin = 1 / Math.max(shared, 1);
  return Math.round(Math.max(0, raw - margin * 0.25) * 100);
}

/** The shape of another person's profile as the app sees it. Never includes email or location. */
export function publicProfile(u, me, extra = {}) {
  const d = distanceKm(me, u);
  // Black Ops members can keep their photos blurred to everyone they have not matched with.
  const blurred = blursPhotos(u) && !extra.matched && u.id !== me.id;
  return {
    id: u.id,
    name: u.name,
    age: ageOf(u.birthdate),
    gender: u.gender,
    job: u.job,
    bio: u.bio,
    tags: u.tags,
    prompts: Array.isArray(u.prompts) ? u.prompts : [],
    openingMove: u.openingMove,
    verified: u.verified === 'verified',
    distanceKm: d == null ? null : Math.max(1, Math.round(d)),
    compat: u.answers ? compatibility(me.answers || [], u.answers) : null,
    photos: (u.photos || []).map((p) => (blurred ? p.blurUrl : p.url)),
    blurred,
    blackops: planOf(u).id === 'blackops',
    ...extra,
  };
}

/** The signed-in user's own profile, with private fields. */
export function ownProfile(u) {
  const { passwordHash, verifySelfie, pushToken, resetCodeHash, resetExpires, resetTries, payAuth, remindedFor, ...rest } = u;
  const p = planOf(u);
  return {
    ...rest,
    membership: {
      plan: p.id,
      name: p.name,
      until: p.id === 'free' ? null : u.planUntil,
      autoRenew: p.id !== 'free' && u.autoRenew && !!payAuth,
      currency: u.planCurrency,
      perks: catalog().find((x) => x.id === p.id),
    },
    age: ageOf(u.birthdate),
    photos: (u.photos || []).map((p) => ({ id: p.id, url: p.url, position: p.position })),
    answers: (u.answers || []).map(({ questionId, answer, accepted, importance }) => ({ questionId, answer, accepted, importance })),
  };
}
