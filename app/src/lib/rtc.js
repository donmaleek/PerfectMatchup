// WebRTC for the web build. The phone apps use rtc.native.js (react-native-webrtc) with the same exports.
import { createElement, useEffect, useRef, useState } from 'react';

const hasWindow = typeof window !== 'undefined';
export const supported = hasWindow && !!window.RTCPeerConnection && !!navigator.mediaDevices?.getUserMedia;
export const PeerConnection = hasWindow ? window.RTCPeerConnection : null;
export const Description = hasWindow ? window.RTCSessionDescription : null;
export const Candidate = hasWindow ? window.RTCIceCandidate : null;

export function getMedia(video, facing = 'user') {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: video ? { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } } : false,
  });
}

/** Swap between front and back cameras without dropping the call. Returns the new facing. */
export async function switchCamera(stream, pc, facing) {
  const next = facing === 'user' ? 'environment' : 'user';
  const fresh = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } });
  const track = fresh.getVideoTracks()[0];
  const old = stream.getVideoTracks()[0];
  const sender = pc?.getSenders().find((x) => x.track && x.track.kind === 'video');
  if (sender) await sender.replaceTrack(track);
  if (old) { stream.removeTrack(old); old.stop(); }
  stream.addTrack(track);
  return next;
}

const flat = (style) => (Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style || {});

export function VideoView({ stream, mirror, muted, style, fit = 'cover' }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) { el.srcObject = stream || null; el.play?.().catch(() => {}); }
  }, [stream]);
  return createElement('video', {
    ref, autoPlay: true, playsInline: true, muted: !!muted,
    style: { width: '100%', height: '100%', objectFit: fit, transform: mirror ? 'scaleX(-1)' : undefined, backgroundColor: '#000', display: 'block', ...flat(style) },
  });
}

/** Plays the other person's voice on voice calls (video calls play it through VideoView). */
export function AudioSink({ stream }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) { el.srcObject = stream || null; el.play?.().catch(() => {}); }
  }, [stream]);
  return createElement('audio', { ref, autoPlay: true, style: { display: 'none' } });
}

/** How loud a stream is right now, 0..1, for the rings that pulse when someone talks. */
export function useLevel(stream) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream || !stream.getAudioTracks().length || !window.AudioContext) return undefined;
    const ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 256;
    src.connect(an);
    const buf = new Uint8Array(an.frequencyBinCount);
    const id = setInterval(() => {
      an.getByteFrequencyData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i];
      setLevel(Math.min(1, sum / buf.length / 70));
    }, 90);
    return () => { clearInterval(id); ctx.close().catch(() => {}); };
  }, [stream]);
  return level;
}

// A soft two-note ring, made with Web Audio so there is no sound file to ship.
let ringCtx = null;
let ringTimer = null;
export function startRing(kind) {
  stopRing();
  if (!hasWindow || !window.AudioContext) return;
  try {
    ringCtx = new AudioContext();
    const play = () => {
      const notes = kind === 'incoming' ? [[880, 0], [1175, 0.18], [880, 0.5], [1175, 0.68]] : [[440, 0], [480, 0]];
      for (const [f, t] of notes) {
        const o = ringCtx.createOscillator();
        const g = ringCtx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const at = ringCtx.currentTime + t;
        const len = kind === 'incoming' ? 0.16 : 1.2;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(kind === 'incoming' ? 0.18 : 0.06, at + 0.02);
        g.gain.linearRampToValueAtTime(0, at + len);
        o.connect(g).connect(ringCtx.destination);
        o.start(at);
        o.stop(at + len + 0.05);
      }
    };
    play();
    ringTimer = setInterval(play, kind === 'incoming' ? 2000 : 3000);
    if (kind === 'incoming') navigator.vibrate?.([400, 200, 400]);
  } catch {}
}
export function stopRing() {
  clearInterval(ringTimer);
  ringTimer = null;
  ringCtx?.close().catch(() => {});
  ringCtx = null;
  if (hasWindow) navigator.vibrate?.(0);
}
