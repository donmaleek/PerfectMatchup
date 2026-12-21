// In-app voice and video calls between matches. The media flows peer to peer over WebRTC (relayed through TURN when
// networks need it); this module only rings, connects and hangs up, over the same Socket.IO connection as chat.
// Calls are never recorded. Each call leaves one line in the chat: completed with its length, missed or declined.
import crypto from 'node:crypto';
import { db } from './lib.js';
import { config } from './config.js';

const calls = new Map(); // callId -> { id, matchId, from, to, video, fromSocket, toSocket, state, startedAt, answeredAt, timer }
const busy = new Map(); // userId -> callId

const otherId = (m, uid) => (m.userAId === uid ? m.userBId : m.userAId);
const live = (m) => m && !m.unmatchedAt && (!m.expiresAt || m.expiresAt.getTime() > Date.now());
const msgOut = (m) => ({ id: m.id, matchId: m.matchId, senderId: m.senderId, kind: m.kind, body: m.body, meta: m.meta, reactions: m.reactions, createdAt: m.createdAt, readAt: m.readAt });

/** ICE servers for a user: STUN always, TURN with short-lived credentials (coturn's shared-secret scheme) if set up. */
export function iceServers(userId) {
  const list = [{ urls: config.rtc.stun }];
  if (config.rtc.turn.length && config.rtc.turnSecret) {
    const username = `${Math.floor(Date.now() / 1000) + 6 * 3600}:${userId}`;
    const credential = crypto.createHmac('sha1', config.rtc.turnSecret).update(username).digest('base64');
    list.push({ urls: config.rtc.turn, username, credential });
  }
  return list;
}

export function attachCalls(io, socket, uid, notify) {
  const emit = (userId, event, payload) => io.to(`user:${userId}`).emit(event, payload);

  async function finish(callId, status) {
    const c = calls.get(callId);
    if (!c) return;
    calls.delete(callId);
    clearTimeout(c.timer);
    if (busy.get(c.from) === callId) busy.delete(c.from);
    if (busy.get(c.to) === callId) busy.delete(c.to);
    const duration = c.answeredAt ? Math.round((Date.now() - c.answeredAt) / 1000) : 0;
    const final = c.answeredAt ? 'completed' : status;
    for (const u of [c.from, c.to]) emit(u, 'call:ended', { callId, status: final, duration });
    try {
      const msg = await db.message.create({
        data: { matchId: c.matchId, senderId: c.from, kind: 'call', body: c.video ? 'Video call' : 'Voice call', meta: { video: c.video, status: final, duration } },
      });
      if (final === 'completed') await db.match.updateMany({ where: { id: c.matchId, expiresAt: { not: null } }, data: { expiresAt: null } });
      const out = msgOut(msg);
      emit(c.from, 'message', out);
      if (final === 'missed') {
        const caller = await db.user.findUnique({ where: { id: c.from }, select: { name: true } });
        await notify(c.to, 'message', out, { title: `Missed ${c.video ? 'video' : 'voice'} call`, body: `${caller?.name || 'Your match'} tried to call you.`, data: { matchId: c.matchId } });
      } else emit(c.to, 'message', out);
    } catch (e) {
      console.warn('[calls] could not log call', e.message);
    }
  }

  socket.on('call:start', async ({ matchId, video } = {}, ack = () => {}) => {
    try {
      if (typeof matchId !== 'string') return ack({ error: 'Bad request' });
      const m = await db.match.findUnique({ where: { id: matchId } });
      if (!live(m) || (m.userAId !== uid && m.userBId !== uid)) return ack({ error: 'This match is no longer available' });
      const to = otherId(m, uid);
      const [me, them] = await Promise.all([
        db.user.findUnique({ where: { id: uid }, include: { photos: { orderBy: { position: 'asc' }, take: 1 } } }),
        db.user.findUnique({ where: { id: to }, select: { banned: true, name: true } }),
      ]);
      if (!me || me.banned || !them || them.banned) return ack({ error: 'This match is no longer available' });
      if (busy.has(uid)) return ack({ error: 'You are already on a call' });
      if (busy.has(to)) return ack({ error: `${them.name} is on another call. Try again in a bit.` });
      const id = crypto.randomBytes(10).toString('hex');
      const c = { id, matchId, from: uid, to, video: !!video, fromSocket: socket.id, toSocket: null, state: 'ringing', startedAt: Date.now() };
      c.timer = setTimeout(() => finish(id, 'missed'), config.rtc.ringSeconds * 1000);
      calls.set(id, c);
      busy.set(uid, id);
      busy.set(to, id);
      const payload = { callId: id, matchId, video: !!video, from: { id: me.id, name: me.name, photo: me.photos[0]?.url || null } };
      await notify(to, 'call:incoming', payload, { title: `${me.name} is calling`, body: video ? 'Video date. Tap to answer.' : 'Voice call. Tap to answer.', data: { matchId, call: id } });
      ack({ callId: id, ringSeconds: config.rtc.ringSeconds });
    } catch (e) {
      console.warn('[calls] start', e.message);
      ack({ error: 'Could not start the call' });
    }
  });

  socket.on('call:accept', ({ callId } = {}) => {
    const c = calls.get(callId);
    if (!c || c.to !== uid || c.state !== 'ringing') return;
    c.state = 'active';
    c.answeredAt = Date.now();
    c.toSocket = socket.id;
    clearTimeout(c.timer);
    io.to(c.fromSocket).emit('call:accepted', { callId });
    // Stop it ringing on this person's other devices.
    socket.to(`user:${uid}`).emit('call:ended', { callId, status: 'answered-elsewhere', duration: 0 });
  });

  socket.on('call:decline', ({ callId } = {}) => {
    const c = calls.get(callId);
    if (c && c.to === uid && c.state === 'ringing') finish(callId, 'declined');
  });

  socket.on('call:end', ({ callId } = {}) => {
    const c = calls.get(callId);
    if (c && (c.from === uid || c.to === uid)) finish(callId, c.from === uid ? 'missed' : 'declined');
  });

  // Offer, answer and ICE candidates, passed only between the two sockets in the call.
  socket.on('call:signal', ({ callId, data } = {}) => {
    const c = calls.get(callId);
    if (!c || c.state !== 'active' || !data || typeof data !== 'object') return;
    const target = socket.id === c.fromSocket ? c.toSocket : socket.id === c.toSocket ? c.fromSocket : null;
    if (target) io.to(target).emit('call:signal', { callId, data });
  });

  socket.on('disconnect', () => {
    for (const c of calls.values()) {
      if (c.fromSocket === socket.id || c.toSocket === socket.id) finish(c.id, c.from === uid ? 'missed' : 'declined');
    }
  });
}
