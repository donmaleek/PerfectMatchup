// When the API answers 402 (a feature needs a plan), the app shows one upgrade sheet instead of an error toast.
let handler = null;
let last = { msg: '', at: 0 };

export const onUpgrade = (fn) => { handler = fn; return () => { if (handler === fn) handler = null; }; };

export function askUpgrade(plan, message) {
  last = { msg: message, at: Date.now() };
  handler?.(plan || 'plus', message);
}

/** True for the error message the upgrade sheet is already showing, so screens don't toast it as well. */
export const alreadyShown = (msg) => msg === last.msg && Date.now() - last.at < 2500;
