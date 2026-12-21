import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, API_URL, clearToken, loadToken, saveToken, setUnauthorizedHandler } from './api';
import { registerPush } from './push';
import { clearMemberHint, setMemberHint } from './handoff';

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState(null);
  const [meta, setMeta] = useState(null);
  const [newMatch, setNewMatch] = useState(null);
  const [unread, setUnread] = useState(0);
  const socket = useRef(null);
  const listeners = useRef(new Set());

  const emit = useCallback((event, payload) => {
    listeners.current.forEach((fn) => fn(event, payload));
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const list = await api('/matches');
      setUnread(list.reduce((n, m) => n + (m.unread ? 1 : 0) + (!m.lastMessage ? 1 : 0), 0));
    } catch {}
  }, []);

  const connect = useCallback((token) => {
    socket.current?.close();
    const s = io(API_URL, { auth: { token }, transports: ['websocket'] });
    s.onAny((event, payload) => {
      emit(event, payload);
      if (event === 'match') setNewMatch(payload);
      if (event === 'message' || event === 'match' || event === 'match:removed') refreshUnread();
      if (event === 'verified') api('/me').then(setMe).catch(() => {});
      if (event === 'membership' && payload?.id) setMe(payload);
    });
    socket.current = s;
  }, [emit, refreshUnread]);

  const signOut = useCallback(async () => {
    socket.current?.close();
    socket.current = null;
    await clearToken();
    clearMemberHint();
    setMe(null);
    setUnread(0);
  }, []);

  const start = useCallback(async (token, user) => {
    setMe(user);
    setMemberHint(user);
    connect(token);
    refreshUnread();
    registerPush().catch(() => {});
  }, [connect, refreshUnread]);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
    (async () => {
      api('/meta').then(setMeta).catch(() => {});
      const token = await loadToken();
      if (token) {
        try {
          await start(token, await api('/me'));
        } catch (e) {
          if (e.status === 401 || e.status === 403) { await clearToken(); clearMemberHint(); }
        }
      }
      setReady(true);
    })();
    return () => socket.current?.close();
  }, [signOut, start]);

  const signIn = useCallback(async ({ token, user }) => {
    await saveToken(token);
    if (!meta) api('/meta').then(setMeta).catch(() => {});
    await start(token, user);
  }, [meta, start]);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  // Keep the website's greeting in step when the name changes.
  useEffect(() => { if (me?.name) setMemberHint(me); }, [me?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendTyping = useCallback((matchId) => socket.current?.emit('typing', { matchId }), []);
  /** Send a socket event (calls use this), with an optional acknowledgement callback. */
  const socketEmit = useCallback((event, payload, ack) => {
    if (!socket.current?.connected) { ack?.({ error: 'You are offline. Check your connection.' }); return; }
    socket.current.emit(event, payload, ack);
  }, []);

  return (
    <Ctx.Provider value={{ ready, me, setMe, meta, signIn, signOut, newMatch, setNewMatch, unread, refreshUnread, subscribe, emit, sendTyping, socketEmit }}>
      {children}
    </Ctx.Provider>
  );
}

export const useSession = () => useContext(Ctx);

/** Run handler(event, payload) for socket events and local app events while mounted. */
export function useEvents(handler) {
  const { subscribe } = useSession();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => subscribe((e, p) => ref.current(e, p)), [subscribe]);
}
