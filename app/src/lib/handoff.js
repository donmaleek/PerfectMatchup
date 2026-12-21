// Website <-> app handoff.
// The website opens the app with an intent: /sign-in?mode=create|signin, plus an optional next=/screen to land on
// after signing in. In return the app leaves a small hint cookie on the shared domain (first name only, never the
// session) so the website can greet members and send them straight into the app.
import { Platform } from 'react-native';

const web = Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined';
const query = web ? new URLSearchParams(window.location.search) : new URLSearchParams();

/** The sign-in screen's starting tab: 'register' unless the website asked for sign in. */
export const initialMode = ['signin', 'login'].includes(query.get('mode')) ? 'login' : 'register';

// Only same-app paths, so a crafted link cannot send people off-site.
const safe = (p) => (typeof p === 'string' && /^\/(?!\/)[\w\-/?=&.%]*$/.test(p) ? p : null);
let pending = safe(query.get('next'));

/** Where to go once signed in (read once). */
export function takeNext() {
  const p = pending;
  pending = null;
  return p;
}

// app.perfectmatchup.com shares cookies with perfectmatchup.com through the parent domain; on localhost cookies are
// shared across ports already, so no domain attribute is needed.
function cookieDomain() {
  const h = window.location.hostname;
  if (h === 'localhost' || /^[\d.]+$/.test(h)) return '';
  return `; domain=.${h.replace(/^(app|www)\./, '')}`;
}

export function setMemberHint(user) {
  if (!web || !user?.name) return;
  const v = encodeURIComponent(JSON.stringify({ n: String(user.name).split(' ')[0].slice(0, 30) }));
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `pm_hint=${v}; path=/; max-age=${60 * 60 * 24 * 60}; SameSite=Lax${cookieDomain()}${secure}`;
}

export function clearMemberHint() {
  if (!web) return;
  document.cookie = `pm_hint=; path=/; max-age=0; SameSite=Lax${cookieDomain()}`;
}
