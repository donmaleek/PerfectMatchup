import http from 'node:http';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import multer from 'multer';
import { config } from './config.js';
import { db, HttpError } from './lib.js';
import { initRealtime } from './realtime.js';
import account from './routes/account.js';
import discover from './routes/discover.js';
import matches from './routes/matches.js';
import admin from './routes/admin.js';
import billing, { startBillingJobs } from './routes/billing.js';

const app = express();
app.set('trust proxy', 1); // behind Caddy
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.corsOrigins.includes('*') ? true : config.corsOrigins }));
// Paystack webhooks need the raw body to check their signature, so they skip the JSON parser.
app.use('/api/billing/webhook', express.raw({ type: '*/*', limit: '200kb' }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ ok: true });
});

app.use('/uploads/photos', express.static(`${config.uploadDir}/photos`, { maxAge: '30d', immutable: true, index: false }));
app.use('/api', account);
app.use('/api/admin', admin);
app.use('/api', billing); // before discover, whose router requires sign-in for everything under it
app.use('/api', discover);
app.use('/api', matches);

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

// Optional: serve the exported web app (Caddy does this in the Docker setup).
if (process.env.WEB_DIR) {
  const dir = path.resolve(process.env.WEB_DIR);
  app.use(express.static(dir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/uploads/') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(dir, 'index.html'));
  });
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That photo is too large (12 MB max)' : err.message });
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message, ...(err.upgrade ? { upgrade: err.upgrade } : {}) });
});

const server = http.createServer(app);
initRealtime(server);
startBillingJobs();
// HOST=127.0.0.1 keeps the API private behind a reverse proxy on the same machine.
server.listen(config.port, process.env.HOST || undefined, () => console.log(`Perfect Matchup API listening on ${process.env.HOST || ''}:${config.port}`));

const stop = async () => {
  server.close();
  await db.$disconnect();
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
