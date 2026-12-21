import { Server } from 'socket.io';
import { Expo } from 'expo-server-sdk';
import { db, verifyToken } from './lib.js';
import { config } from './config.js';
import { isQuiet } from './plans.js';
import { attachCalls } from './calls.js';

let io;
const expo = new Expo();
const online = new Map(); // userId -> number of open sockets

export function initRealtime(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: config.corsOrigins.includes('*') ? true : config.corsOrigins },
    path: '/socket.io',
  });
  io.use((socket, next) => {
    const id = verifyToken(socket.handshake.auth?.token);
    if (!id) return next(new Error('unauthorized'));
    socket.data.userId = id;
    next();
  });
  io.on('connection', (socket) => {
    const uid = socket.data.userId;
    socket.join(`user:${uid}`);
    online.set(uid, (online.get(uid) || 0) + 1);
    attachCalls(io, socket, uid, notify);
    socket.on('typing', async ({ matchId } = {}) => {
      if (typeof matchId !== 'string') return;
      const m = await db.match.findUnique({ where: { id: matchId } });
      if (!m || m.unmatchedAt || (m.userAId !== uid && m.userBId !== uid)) return;
      const other = m.userAId === uid ? m.userBId : m.userAId;
      io.to(`user:${other}`).emit('typing', { matchId });
    });
    socket.on('disconnect', () => {
      const n = (online.get(uid) || 1) - 1;
      if (n <= 0) online.delete(uid);
      else online.set(uid, n);
    });
  });
}

export const isOnline = (userId) => online.has(userId);

/** Send an event to a user's open apps; if none are open, fall back to a push notification. */
export async function notify(userId, event, payload, push) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
  if (!push || online.has(userId)) return;
  try {
    const u = await db.user.findUnique({ where: { id: userId }, select: { pushToken: true, quietPush: true, plan: true, planUntil: true } });
    if (!u?.pushToken || !Expo.isExpoPushToken(u.pushToken)) return;
    // Black Ops quiet notifications: nothing on the lock screen says who, or that it is a dating app.
    const quiet = isQuiet(u);
    await expo.sendPushNotificationsAsync([{ to: u.pushToken, sound: quiet ? null : 'default', title: quiet ? 'Update' : push.title, body: quiet ? 'You have a new update.' : push.body, data: { event, ...push.data } }]);
  } catch (e) {
    console.warn('[push] failed', e.message);
  }
}
