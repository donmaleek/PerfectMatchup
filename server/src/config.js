import path from 'node:path';

const env = process.env;

if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) {
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  }
  console.warn('[config] JWT_SECRET is missing or short; using an insecure development secret');
}

export const config = {
  port: Number(env.PORT || 4000),
  jwtSecret: env.JWT_SECRET || 'dev-only-secret-change-me-dev-only-secret',
  jwtExpires: env.JWT_EXPIRES || '30d',
  uploadDir: path.resolve(env.UPLOAD_DIR || './uploads'),
  publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  corsOrigins: (env.CORS_ORIGINS || '*').split(',').map((s) => s.trim()),
  adminEmails: (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  smtp: env.SMTP_HOST
    ? { host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_PORT === '465', auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined }
    : null,
  mailFrom: env.MAIL_FROM || 'Perfect Matchup <no-reply@localhost>',
  // The web app's address, where Paystack sends people back after paying.
  appUrl: (env.APP_URL || env.PUBLIC_URL || 'http://localhost:8081').replace(/\/$/, ''),
  // Calls: STUN finds a direct path; TURN relays when networks block it (common on mobile data). See README.
  rtc: {
    stun: (env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302').split(',').map((s) => s.trim()).filter(Boolean),
    turn: (env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean),
    turnSecret: env.TURN_SECRET || '',
    ringSeconds: 35,
  },
  paystack: {
    secret: env.PAYSTACK_SECRET_KEY || '',
    // Without a key, development uses a pretend checkout page so the whole flow can be tried. Never in production.
    testCheckout: !env.PAYSTACK_SECRET_KEY && env.NODE_ENV !== 'production',
  },
  limits: {
    sparksPerDay: Number(env.SPARKS_PER_DAY || 3),
    revealsPerDay: Number(env.REVEALS_PER_DAY || 3),
    picksPerDay: 5,
    maxPhotos: 6,
    matchHours: 24,
    boostMinutes: 30,
  },
};
