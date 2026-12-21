// Membership checkout: Paystack on the web (M-Pesa or card), opened in the browser on phones.
import { AppState, Linking, Platform } from 'react-native';
import { api } from './api';

const web = Platform.OS === 'web' && typeof window !== 'undefined';

/** Kenya pays in shillings (M-Pesa or card); everywhere else in US dollars. */
export function defaultCurrency() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const loc = (Intl.DateTimeFormat().resolvedOptions().locale || '').toUpperCase();
    return tz === 'Africa/Nairobi' || loc.endsWith('-KE') ? 'KES' : 'USD';
  } catch {
    return 'USD';
  }
}

export function money(amount, currency) {
  const n = amount / 100;
  return currency === 'KES' ? `KES ${Math.round(n).toLocaleString('en-US')}` : `$${n % 1 ? n.toFixed(2) : n}`;
}

/**
 * Start paying for a plan. On the web the page goes to Paystack and comes back to /membership?ref=...
 * On phones the checkout opens in the browser; onReturn(ref) runs when the person comes back to the app.
 */
export async function startCheckout(plan, currency, onReturn) {
  const res = await api('/billing/checkout', { method: 'POST', body: { plan, currency, platform: web ? 'web' : 'native' } });
  if (web) {
    window.location.assign(res.url);
    return res;
  }
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') { sub.remove(); onReturn?.(res.reference); }
  });
  await Linking.openURL(res.url);
  return res;
}

/** Ask the server whether a payment went through, a few times while Paystack confirms it. */
export async function waitForPayment(ref, tries = 10) {
  for (let i = 0; i < tries; i++) {
    const r = await api(`/billing/verify/${encodeURIComponent(ref)}`);
    if (r.payment.status !== 'pending') return r;
    await new Promise((ok) => setTimeout(ok, 2000));
  }
  return api(`/billing/verify/${encodeURIComponent(ref)}`);
}
