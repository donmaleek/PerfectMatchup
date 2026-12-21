// WebRTC for the iPhone and Android apps (react-native-webrtc; needs a development or store build, not Expo Go).
import { Vibration } from 'react-native';
import { RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, RTCView, mediaDevices } from 'react-native-webrtc';

export const supported = true;
export const PeerConnection = RTCPeerConnection;
export const Description = RTCSessionDescription;
export const Candidate = RTCIceCandidate;

export const getMedia = (video, facing = 'user') =>
  mediaDevices.getUserMedia({ audio: true, video: video ? { facingMode: facing, frameRate: 30, width: 1280, height: 720 } : false });

export async function switchCamera(stream, _pc, facing) {
  // react-native-webrtc flips the camera in place on the same track.
  stream.getVideoTracks()[0]?._switchCamera?.();
  return facing === 'user' ? 'environment' : 'user';
}

export function VideoView({ stream, mirror, style, fit = 'cover', onTop }) {
  if (!stream) return null;
  return <RTCView streamURL={stream.toURL()} mirror={!!mirror} objectFit={fit} zOrder={onTop ? 1 : 0} style={[{ width: '100%', height: '100%' }, style]} />;
}

export const AudioSink = () => null; // remote audio plays by itself on phones
export const useLevel = () => 0;

export function startRing(kind) {
  if (kind === 'incoming') Vibration.vibrate([0, 700, 900], true);
}
export function stopRing() {
  Vibration.cancel();
}
