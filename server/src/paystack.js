// Minimal Paystack client: https://paystack.com/docs/api/
import crypto from 'node:crypto';
import { config } from './config.js';

const BASE = 'https://api.paystack.co';

async function call(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: `Bearer ${config.paystack.secret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status === false) {
    const e = new Error(json.message || `Paystack ${res.status}`);
    e.status = 502;
    throw e;
  }
  return json.data;
}

/** Start a checkout. Kenya pays with M-Pesa or card; US dollars by card. */
export const initialize = ({ email, amount, currency, reference, callbackUrl, metadata }) =>
  call('POST', '/transaction/initialize', {
    email,
    amount,
    currency,
    reference,
    callback_url: callbackUrl,
    channels: currency === 'KES' ? ['mobile_money', 'card'] : ['card'],
    metadata,
  });

export const verify = (reference) => call('GET', `/transaction/verify/${encodeURIComponent(reference)}`);

/** Charge a saved card again (monthly renewal). */
export const chargeAuthorization = ({ authorizationCode, email, amount, currency, reference }) =>
  call('POST', '/transaction/charge_authorization', { authorization_code: authorizationCode, email, amount, currency, reference });

/** Paystack signs webhooks with HMAC-SHA512 of the raw body using the secret key. */
export function validSignature(raw, signature) {
  if (!config.paystack.secret || !signature || !raw) return false;
  const want = crypto.createHmac('sha512', config.paystack.secret).update(raw).digest('hex');
  const a = Buffer.from(want);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
