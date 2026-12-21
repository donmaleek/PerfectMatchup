// Memberships: what each plan includes and what it costs. The server is the only judge of entitlements;
// the apps and the website just display what /api/billing/plans returns.
import { HttpError } from './lib.js';

const UNLIMITED = 1e9;

export const PLANS = {
  free: {
    id: 'free',
    name: 'Free',
    likesPerDay: 50,
    sparksPerDay: 1,
    revealsPerDay: 1,
    rewind: false,
    incognito: false,
    boostsPerMonth: 0,
    discretion: false,
    matchmaker: false,
  },
  plus: {
    id: 'plus',
    name: 'Plus',
    likesPerDay: UNLIMITED,
    sparksPerDay: 5,
    revealsPerDay: UNLIMITED,
    rewind: true,
    incognito: true,
    boostsPerMonth: 1,
    discretion: false,
    matchmaker: false,
  },
  blackops: {
    id: 'blackops',
    name: 'Black Ops',
    likesPerDay: UNLIMITED,
    sparksPerDay: 10,
    revealsPerDay: UNLIMITED,
    rewind: true,
    incognito: true,
    boostsPerMonth: 4,
    discretion: true,
    matchmaker: true,
    introsPerWeek: 3,
  },
};

/** Prices per 30 days, in each currency's subunit (cents). Local price in Kenya, US dollars elsewhere. */
export const PRICES = {
  plus: { KES: 99900, USD: 999 },
  blackops: { KES: 649900, USD: 5000 },
};
export const CURRENCIES = ['KES', 'USD'];
export const PERIOD_DAYS = 30;

export const isUnlimited = (n) => n >= UNLIMITED;

/** The plan a user actually has right now: a lapsed membership counts as free. */
export function planOf(user) {
  if (!user || user.plan === 'free' || !user.planUntil) return PLANS.free;
  if (new Date(user.planUntil).getTime() <= Date.now()) return PLANS.free;
  return PLANS[user.plan] || PLANS.free;
}

/** Throws a 402 that the apps turn into an upgrade prompt. */
export function needPlan(user, check, message, plan = 'plus') {
  if (check(planOf(user))) return;
  const e = new HttpError(402, message);
  e.upgrade = plan;
  throw e;
}

// Discretion settings only work while the member is on Black Ops; incognito needs any paid plan.
export const isIncognito = (u) => !!u.incognito && planOf(u).incognito;
export const blursPhotos = (u) => !!u.blurPhotos && planOf(u).discretion;
export const isQuiet = (u) => !!u.quietPush && planOf(u).discretion;
export const wantsVerifiedOnly = (u) => !!u.verifiedOnly && planOf(u).discretion;

/** Public description for the apps and the website. */
export function catalog() {
  const show = (n) => (isUnlimited(n) ? null : n);
  return Object.values(PLANS).map((p) => ({
    id: p.id,
    name: p.name,
    prices: PRICES[p.id] || null,
    periodDays: PERIOD_DAYS,
    likesPerDay: show(p.likesPerDay),
    sparksPerDay: p.sparksPerDay,
    revealsPerDay: show(p.revealsPerDay),
    rewind: p.rewind,
    incognito: p.incognito,
    boostsPerMonth: p.boostsPerMonth,
    discretion: p.discretion,
    matchmaker: p.matchmaker,
    introsPerWeek: p.introsPerWeek || 0,
  }));
}
