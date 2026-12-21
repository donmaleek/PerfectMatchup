// The full-screen call experience: ringing, connecting, the live call, and how it ended.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCall } from '../lib/calls';
import { AudioSink, VideoView, useLevel } from '../lib/rtc';
import { api } from '../lib/api';
import { fonts } from '../lib/theme';
import { native, shadow } from './fancy';

const GREEN = ['#3BE38B', '#1DB56A'];
const RED = ['#FF6B7E', '#E0243F'];

const OPENERS = [
  'What was the best part of your week?',
  'Describe your perfect Sunday in three words.',
  'What are you secretly very good at?',
  'Last song you had on repeat?',
  'Beach holiday or mountain cabin?',
  'What would your best friend say about you?',
  'Street food you would cross the city for?',
  'What is something you want to learn this year?',
];

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Soft rings that ripple out from the photo while ringing, and swell when the other person talks. */
function Ripples({ size, level = 0, active }) {
  const waves = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!active) return undefined;
    const loops = waves.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 700),
      Animated.timing(v, { toValue: 1, duration: 2100, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: native }),
    ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [active, waves]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      {active ? waves.map((v, i) => (
        <Animated.View key={i} style={{
          position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: 'rgba(255,120,160,0.7)',
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
        }} />
      )) : (
        <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: 'rgba(255,120,160,0.55)', transform: [{ scale: 1.06 + level * 0.35 }], opacity: 0.35 + level * 0.65 }} />
      )}
    </View>
  );
}

function Portrait({ photo, size = 156, level, ringing }) {
  return (
    <View style={{ width: size * 2.2, height: size * 2.2, alignItems: 'center', justifyContent: 'center' }}>
      <Ripples size={size + 14} level={level} active={ringing} />
      <LinearGradient colors={['#FFC83D', '#FF4D80', '#D81B4F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[{ width: size + 10, height: size + 10, borderRadius: (size + 10) / 2, alignItems: 'center', justifyContent: 'center' }, shadow('rgba(255,61,116,0.6)', 0, 60, 0.6)]}>
        <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#2E0F21', borderWidth: 3, borderColor: '#14030B' }}>
          {photo ? <Image source={{ uri: photo }} style={{ width: '100%', height: '100%' }} /> : <Ionicons name="person" size={size * 0.5} color="#C3A2B0" style={{ alignSelf: 'center', marginTop: size * 0.2 }} />}
        </View>
      </LinearGradient>
    </View>
  );
}

/** Round call control with a label underneath. */
function Control({ icon, label, onPress, colors, on, big, hang }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(v, { toValue: x, friction: 5, tension: 260, useNativeDriver: native }).start();
  const size = big ? 72 : 58;
  return (
    <Pressable onPress={onPress} onPressIn={() => to(0.88)} onPressOut={() => to(1)} accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', gap: 8, width: big ? 92 : 74 }}>
      <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', transform: [{ scale: v }] }, colors ? shadow(colors[1], 10, 30, 0.6) : null,
        !colors && { backgroundColor: on ? '#fff' : 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }]}>
        {colors ? <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} /> : null}
        <Ionicons name={icon} size={big ? 32 : 25} color={on && !colors ? '#14030B' : '#fff'} style={hang ? { transform: [{ rotate: '135deg' }] } : null} />
      </Animated.View>
      <Text style={st.ctlLabel} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** A gentle bob for the accept button so it invites a tap. */
function Bob({ children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    l.start();
    return () => l.stop();
  }, [v]);
  return <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }}>{children}</Animated.View>;
}

/** Conversation starters for the quiet moments, drawn from their profile when we can. */
function Icebreaker({ peerId, name }) {
  const [list, setList] = useState(OPENERS);
  const [i, setI] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let live = true;
    api(`/profiles/${peerId}`).then((p) => {
      if (!live) return;
      const own = (p.prompts || []).map((x) => `Ask ${name} about “${x.q.replace(/[.?!]$/, '')}”`);
      const tags = (p.tags || []).slice(0, 3).map((t) => `You both could talk about ${t.toLowerCase()}. Ask what got them into it.`);
      setList([...own, ...tags, ...OPENERS]);
    }).catch(() => {});
    return () => { live = false; };
  }, [peerId, name]);
  const next = () => {
    Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: native }).start(() => {
      setI((x) => (x + 1) % list.length);
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: native }).start();
    });
  };
  return (
    <Pressable onPress={next} accessibilityRole="button" accessibilityLabel="Show another conversation starter" style={st.ice}>
      <Ionicons name="sparkles" size={16} color="#FFC83D" />
      <Animated.Text style={[st.iceText, { opacity: fade }]} numberOfLines={2}>{list[i % list.length]}</Animated.Text>
      <Ionicons name="shuffle" size={16} color="rgba(255,255,255,0.6)" />
    </Pressable>
  );
}

export default function CallScreen() {
  const call = useCall();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [now, setNow] = useState(Date.now());
  const [showIce, setShowIce] = useState(false);
  const [hideUi, setHideUi] = useState(false);
  const enter = useRef(new Animated.Value(0)).current;
  const c = call?.call;
  const level = useLevel(c?.phase === 'active' ? call.remote : null);

  useEffect(() => {
    if (!c) return undefined;
    Animated.spring(enter, { toValue: 1, friction: 9, tension: 70, useNativeDriver: native }).start();
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => { clearInterval(id); enter.setValue(0); };
  }, [!!c]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c?.phase !== 'active') setHideUi(false); }, [c?.phase]);

  const remoteHasVideo = useMemo(() => !!call?.remote?.getVideoTracks?.().length, [call?.remote, now]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!call || !c) return null;
  const { local, remote, muted, camOff, accept, decline, hangUp, toggleMute, toggleCam, flip } = call;
  const peer = c.peer || {};
  const myVideo = c.role === 'caller' ? c.video : c.myVideo ?? c.video;
  const showRemoteVideo = c.phase === 'active' && c.video && remoteHasVideo;
  const elapsed = c.answeredAt ? Math.round((now - c.answeredAt) / 1000) : 0;
  const kind = c.video ? 'video date' : 'voice call';
  const status = {
    outgoing: c.id ? 'Ringing…' : 'Calling…',
    incoming: c.video ? 'wants a video date' : 'is calling you',
    connecting: 'Connecting securely…',
    active: clock(elapsed),
    ended: c.endText + (c.duration ? ` · ${clock(c.duration)}` : ''),
  }[c.phase];

  const openSafety = () => { hangUp(); router.push(`/chat/${c.matchId}?safety=1`); };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => (c.phase === 'incoming' ? decline() : null)} statusBarTranslucent>
      <Animated.View style={[st.root, { opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [1.06, 1] }) }] }]}>
        {/* Backdrop: their face, blurred and warm, or their live video once we're connected. */}
        {showRemoteVideo ? (
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setHideUi((x) => !x)} accessibilityLabel="Show or hide call controls">
            <VideoView stream={remote} style={StyleSheet.absoluteFill} />
          </Pressable>
        ) : (
          <View style={StyleSheet.absoluteFill}>
            {peer.photo ? <Image source={{ uri: peer.photo }} blurRadius={Platform.OS === 'web' ? 0 : 50} resizeMode="cover" style={[StyleSheet.absoluteFill, { opacity: 0.55 }, Platform.OS === 'web' && { filter: 'blur(50px) saturate(1.5)', transform: [{ scale: 1.3 }] }]} /> : null}
            <LinearGradient colors={['rgba(122,13,44,0.55)', 'rgba(20,3,11,0.82)', '#14030B']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
          </View>
        )}
        {remote && !showRemoteVideo ? <AudioSink stream={remote} /> : null}
        {showRemoteVideo ? <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.55)', 'transparent', 'transparent', 'rgba(0,0,0,0.65)']} locations={[0, 0.22, 0.7, 1]} style={StyleSheet.absoluteFill} /> : null}

        {/* Top bar */}
        <View style={[st.top, { paddingTop: insets.top + 14, opacity: hideUi ? 0 : 1 }]} pointerEvents={hideUi ? 'none' : 'box-none'}>
          <View style={st.lock}><Ionicons name="lock-closed" size={12} color="rgba(255,255,255,0.75)" /><Text style={st.lockT}>Private · never recorded</Text></View>
          {showRemoteVideo ? (
            <View style={{ alignItems: 'center', marginTop: 10 }}>
              <Text style={st.nameSm}>{peer.name}</Text>
              <Text style={st.timer}>{status}</Text>
            </View>
          ) : null}
        </View>

        {/* Centre: the person you're calling */}
        {!showRemoteVideo ? (
          <View style={st.centre} pointerEvents="box-none">
            <Portrait photo={peer.photo} size={c.phase === 'active' ? 140 : 156} level={level} ringing={c.phase === 'outgoing' || c.phase === 'incoming' || c.phase === 'connecting'} />
            <Text style={st.name}>{peer.name}</Text>
            <Text style={[st.status, c.phase === 'active' && st.timerBig, c.phase === 'ended' && { color: '#FF9AB6' }]}>{status}</Text>
            {c.phase === 'incoming' || c.phase === 'outgoing' ? (
              <View style={st.kind}><Ionicons name={c.video ? 'videocam' : 'call'} size={13} color="#FFC83D" /><Text style={st.kindT}>{kind.toUpperCase()}</Text></View>
            ) : null}
            {c.phase === 'active' && c.video && !remoteHasVideo ? <Text style={st.hint}>{peer.name} has their camera off</Text> : null}
          </View>
        ) : <View style={{ flex: 1 }} pointerEvents="none" />}

        {/* My own camera, picture in picture */}
        {local && myVideo && c.phase !== 'ended' ? (
          <View style={[st.pip, { top: insets.top + (showRemoteVideo ? 90 : 60) }, shadow('#000', 10, 30, 0.5)]}>
            {camOff ? (
              <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#2E0F21' }]}><Ionicons name="videocam-off" size={22} color="#C3A2B0" /></View>
            ) : <VideoView stream={local} mirror={call.facing === 'user'} muted onTop />}
          </View>
        ) : null}

        {/* Bottom: icebreaker and controls */}
        <View style={[st.bottom, { paddingBottom: insets.bottom + 26, opacity: hideUi ? 0 : 1 }]} pointerEvents={hideUi ? 'none' : 'box-none'}>
          {c.phase === 'active' && showIce ? <Icebreaker peerId={peer.id} name={peer.name} /> : null}

          {c.phase === 'incoming' ? (
            <View style={st.row}>
              <Control icon="call" hang label="Decline" colors={RED} big onPress={decline} />
              {c.video ? <Control icon="call" label="Voice only" onPress={() => accept(false)} /> : null}
              <Bob><Control icon={c.video ? 'videocam' : 'call'} label="Accept" colors={GREEN} big onPress={() => accept(true)} /></Bob>
            </View>
          ) : c.phase === 'ended' ? null : (
            <View style={c.phase === 'active' ? st.panel : null}>
              {c.phase === 'active' ? (
                <View style={st.row}>
                  <Control icon={muted ? 'mic-off' : 'mic'} label={muted ? 'Unmute' : 'Mute'} on={muted} onPress={toggleMute} />
                  {myVideo ? <Control icon={camOff ? 'videocam-off' : 'videocam'} label={camOff ? 'Camera on' : 'Camera off'} on={camOff} onPress={toggleCam} /> : null}
                  {myVideo ? <Control icon="camera-reverse" label="Flip" onPress={flip} /> : null}
                  <Control icon="sparkles" label="Ideas" on={showIce} onPress={() => setShowIce((x) => !x)} />
                </View>
              ) : null}
              <View style={[st.row, { marginTop: c.phase === 'active' ? 18 : 0 }]}>
                {c.phase === 'active' ? <Control icon="shield-checkmark" label="Safety" onPress={openSafety} /> : null}
                <Control icon="call" hang label={c.phase === 'active' ? 'End' : 'Cancel'} colors={RED} big onPress={hangUp} />
                {c.phase === 'active' ? <View style={{ width: 74 }} /> : null}
              </View>
            </View>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#14030B', overflow: 'hidden' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  lock: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(0,0,0,0.28)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  lockT: { color: 'rgba(255,255,255,0.8)', fontFamily: fonts.medium, fontSize: 12 },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  name: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 34, marginTop: -18, textAlign: 'center' },
  nameSm: { color: '#fff', fontFamily: fonts.display, fontSize: 20 },
  status: { color: 'rgba(255,255,255,0.78)', fontFamily: fonts.medium, fontSize: 16, marginTop: 6, textAlign: 'center' },
  timerBig: { fontFamily: fonts.display, fontSize: 20, color: '#fff', letterSpacing: 1, fontVariant: ['tabular-nums'] },
  timer: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.bold, fontSize: 14, marginTop: 2, fontVariant: ['tabular-nums'] },
  kind: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(255,200,61,0.12)', borderWidth: 1, borderColor: 'rgba(255,200,61,0.35)' },
  kindT: { color: '#FFC83D', fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.4 },
  hint: { color: 'rgba(255,255,255,0.6)', fontFamily: fonts.body, fontSize: 14, marginTop: 10 },
  pip: { position: 'absolute', right: 16, width: 108, height: 152, borderRadius: 20, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)', backgroundColor: '#000', zIndex: 4 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 16, zIndex: 3 },
  panel: { alignItems: 'center', paddingVertical: 18, paddingHorizontal: 10, borderRadius: 32, backgroundColor: 'rgba(20,3,11,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', ...(Platform.OS === 'web' ? { backdropFilter: 'blur(18px)' } : {}) },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6 },
  ctlLabel: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.medium, fontSize: 12 },
  ice: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 440, width: '100%', marginBottom: 14, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(255,200,61,0.1)', borderWidth: 1, borderColor: 'rgba(255,200,61,0.35)' },
  iceText: { flex: 1, color: '#fff', fontFamily: fonts.medium, fontSize: 15 },
});

