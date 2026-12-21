// In-app voice and video calls. Signalling goes over the chat socket (see server/src/calls.js);
// audio and video go directly between the two phones, relayed through TURN only when a network needs it.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useEvents, useSession } from './session';
import { Candidate, Description, PeerConnection, getMedia, startRing, stopRing, supported, switchCamera } from './rtc';

const Ctx = createContext(null);
export const useCall = () => useContext(Ctx);

const ENDED_TEXT = {
  completed: 'Call ended',
  missed: 'No answer',
  declined: 'Call declined',
  failed: 'Call dropped',
  error: 'Could not connect',
};

export function CallProvider({ children }) {
  const { socketEmit } = useSession();
  const [call, setCall] = useState(null);
  const [local, setLocal] = useState(null);
  const [remote, setRemote] = useState(null);
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facing, setFacing] = useState('user');
  const pc = useRef(null);
  const queue = useRef([]);
  const callRef = useRef(null);
  const localRef = useRef(null);
  const ice = useRef(null);
  callRef.current = call;
  localRef.current = local;

  const patch = (p) => setCall((c) => (c ? { ...c, ...p } : c));

  const cleanup = useCallback(() => {
    stopRing();
    try { pc.current?.close(); } catch {}
    pc.current = null;
    queue.current = [];
    localRef.current?.getTracks().forEach((t) => t.stop());
    setLocal(null);
    setRemote(null);
    setMuted(false);
    setCamOff(false);
    setFacing('user');
  }, []);

  // Show how the call ended for a moment, then close the call screen.
  const finish = useCallback((status, extra = {}) => {
    cleanup();
    const c = callRef.current;
    if (!c) return;
    if (status === 'answered-elsewhere') { setCall(null); return; }
    setCall({ ...c, phase: 'ended', endText: extra.text || ENDED_TEXT[status] || 'Call ended', duration: extra.duration ?? (c.answeredAt ? Math.round((Date.now() - c.answeredAt) / 1000) : 0) });
    setTimeout(() => setCall((cur) => (cur && cur.id === c.id && cur.phase === 'ended' ? null : cur)), 2200);
  }, [cleanup]);

  const iceServers = useCallback(async () => {
    if (!ice.current) {
      try { ice.current = (await api('/rtc/ice')).iceServers; } catch { ice.current = [{ urls: ['stun:stun.l.google.com:19302'] }]; }
      setTimeout(() => { ice.current = null; }, 3 * 3600e3); // TURN credentials are short-lived
    }
    return ice.current;
  }, []);

  const makePeer = useCallback(async (callId, stream) => {
    const p = new PeerConnection({ iceServers: await iceServers() });
    stream.getTracks().forEach((t) => p.addTrack(t, stream));
    p.addEventListener('icecandidate', (e) => { if (e.candidate) socketEmit('call:signal', { callId, data: { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate } }); });
    p.addEventListener('track', (e) => { if (e.streams?.[0]) setRemote(e.streams[0]); });
    p.addEventListener('connectionstatechange', () => {
      const s = p.connectionState;
      if (s === 'connected') {
        stopRing();
        setCall((c) => (c && c.phase !== 'active' ? { ...c, phase: 'active', answeredAt: c.answeredAt || Date.now() } : c));
      }
      if (s === 'failed') { socketEmit('call:end', { callId }); finish('failed'); }
    });
    pc.current = p;
    return p;
  }, [finish, iceServers, socketEmit]);

  const media = async (video) => {
    if (!supported) throw new Error('Calls need a newer browser.');
    try {
      const s = await getMedia(video, 'user');
      setLocal(s);
      localRef.current = s;
      return s;
    } catch {
      throw new Error(video ? 'Allow camera and microphone access to start a video date.' : 'Allow microphone access to call.');
    }
  };

  /** Call a match. peer: { id, name, photo, prompts?, tags? } */
  const start = useCallback(async (matchId, peer, video) => {
    if (callRef.current) return;
    const draft = { id: null, matchId, peer, video, role: 'caller', phase: 'outgoing', startedAt: Date.now() };
    setCall(draft);
    callRef.current = draft;
    try {
      await media(video);
    } catch (e) {
      setCall({ ...draft, phase: 'ended', endText: e.message, duration: 0 });
      setTimeout(() => setCall(null), 2600);
      return;
    }
    startRing('outgoing');
    socketEmit('call:start', { matchId, video }, (res) => {
      if (!res || res.error) { finish('error', { text: res?.error || 'Could not start the call' }); return; }
      patch({ id: res.callId });
    });
  }, [finish, socketEmit]);

  const accept = useCallback(async (withVideo = true) => {
    const c = callRef.current;
    if (!c || c.phase !== 'incoming') return;
    stopRing();
    const video = c.video && withVideo;
    patch({ phase: 'connecting', myVideo: video });
    let s;
    try { s = await media(video); } catch (e) {
      socketEmit('call:decline', { callId: c.id });
      finish('error', { text: e.message });
      return;
    }
    await makePeer(c.id, s);
    socketEmit('call:accept', { callId: c.id });
  }, [finish, makePeer, socketEmit]);

  const decline = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    socketEmit('call:decline', { callId: c.id });
    cleanup();
    setCall(null);
  }, [cleanup, socketEmit]);

  const hangUp = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    if (c.id) socketEmit('call:end', { callId: c.id });
    finish(c.answeredAt ? 'completed' : 'missed', c.role === 'caller' && !c.answeredAt ? { text: 'Call cancelled' } : {});
  }, [finish, socketEmit]);

  const toggleMute = useCallback(() => {
    const t = localRef.current?.getAudioTracks()[0];
    if (t) { t.enabled = !t.enabled; setMuted(!t.enabled); }
  }, []);
  const toggleCam = useCallback(() => {
    const t = localRef.current?.getVideoTracks()[0];
    if (t) { t.enabled = !t.enabled; setCamOff(!t.enabled); }
  }, []);
  const flip = useCallback(async () => {
    if (!localRef.current) return;
    try { setFacing(await switchCamera(localRef.current, pc.current, facing)); } catch {}
  }, [facing]);

  useEvents(async (event, p) => {
    const c = callRef.current;
    if (event === 'call:incoming') {
      if (c) return; // the server already refuses a second call; this is a guard
      setCall({ id: p.callId, matchId: p.matchId, peer: p.from, video: p.video, role: 'callee', phase: 'incoming', startedAt: Date.now() });
      startRing('incoming');
      return;
    }
    if (!c || !p || p.callId !== c.id) return;
    if (event === 'call:accepted' && c.role === 'caller') {
      stopRing();
      patch({ phase: 'connecting' });
      const peer = await makePeer(c.id, localRef.current);
      const offer = await peer.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true });
      await peer.setLocalDescription(offer);
      socketEmit('call:signal', { callId: c.id, data: { sdp: { type: offer.type, sdp: offer.sdp } } });
    }
    if (event === 'call:signal' && pc.current) {
      const { sdp, candidate } = p.data || {};
      try {
        if (sdp) {
          await pc.current.setRemoteDescription(new Description(sdp));
          if (sdp.type === 'offer') {
            const answer = await pc.current.createAnswer();
            await pc.current.setLocalDescription(answer);
            socketEmit('call:signal', { callId: c.id, data: { sdp: { type: answer.type, sdp: answer.sdp } } });
          }
          for (const q of queue.current.splice(0)) await pc.current.addIceCandidate(new Candidate(q)).catch(() => {});
        } else if (candidate) {
          if (pc.current.remoteDescription) await pc.current.addIceCandidate(new Candidate(candidate)).catch(() => {});
          else queue.current.push(candidate);
        }
      } catch (e) {
        console.warn('[call] signal', e?.message);
      }
    }
    if (event === 'call:ended' && c.phase !== 'ended') finish(p.status, { duration: p.duration });
  });

  // Leaving the app's page mid-call (web) hangs up properly.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return undefined;
    const bye = () => { const c = callRef.current; if (c?.id) socketEmit('call:end', { callId: c.id }); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [socketEmit]);

  return (
    <Ctx.Provider value={{ call, local, remote, muted, camOff, facing, start, accept, decline, hangUp, toggleMute, toggleCam, flip, supported }}>
      {children}
    </Ctx.Provider>
  );
}
