// Profiles already loaded elsewhere (feed, picks, matches), so the profile screen opens instantly.
export const profileCache = new Map();
export const remember = (list) => { for (const p of list) if (p?.id) profileCache.set(p.id, p); return list; };
