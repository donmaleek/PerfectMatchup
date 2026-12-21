import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

export const db = new PrismaClient();

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const today = () => new Date().toISOString().slice(0, 10); // UTC day, used for daily limits

export function ageOf(birthdate) {
  const b = new Date(birthdate);
  const n = new Date();
  let a = n.getUTCFullYear() - b.getUTCFullYear();
  if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) a--;
  return a;
}

export function distanceKm(a, b) {
  if (a.lat == null || b.lat == null) return null;
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const signToken = (user) => jwt.sign({ sub: user.id }, config.jwtSecret, { expiresIn: config.jwtExpires });

export function verifyToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret).sub;
  } catch {
    return null;
  }
}

/** Express middleware: requires a valid bearer token and a non-banned user. */
export async function auth(req, _res, next) {
  const h = req.headers.authorization || '';
  const id = h.startsWith('Bearer ') ? verifyToken(h.slice(7)) : null;
  if (!id) throw new HttpError(401, 'Please sign in');
  const user = await db.user.findUnique({ where: { id }, include: { photos: { orderBy: { position: 'asc' } }, answers: true } });
  if (!user) throw new HttpError(401, 'Account not found');
  if (user.banned) throw new HttpError(403, 'This account has been suspended');
  if (config.adminEmails.includes(user.email)) user.isAdmin = true;
  req.user = user;
  db.user.update({ where: { id }, data: { lastActive: new Date() } }).catch(() => {});
  next();
}

export function adminOnly(req, _res, next) {
  if (!req.user.isAdmin) throw new HttpError(403, 'Admins only');
  next();
}

/** Parse a body with a zod schema, turning failures into a 400 with a readable message. */
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new HttpError(400, `${i.path.join('.') || 'input'}: ${i.message}`);
  }
  return r.data;
}

export const pair = (x, y) => (x < y ? [x, y] : [y, x]);
