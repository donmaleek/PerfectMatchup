import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useScreen } from '../lib/screen';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSession } from '../lib/session';
import { fonts } from '../lib/theme';
import { GRAD, GradientButton, native, shadow } from './fancy';

/** One heart drifting up the screen. */
function Floater({ i, h }) {
  const v = useRef(new Animated.Value(0)).current;
  const seed = useRef({ x: (i * 37) % 100, d: 3800 + ((i * 613) % 2400), delay: (i * 260) % 2600, s: 12 + ((i * 7) % 18), r: ((i * 53) % 60) - 30 }).current;
  useEffect(() => {
    const r = Animated.loop(Animated.timing(v, { toValue: 1, duration: seed.d, delay: seed.delay, easing: Easing.out(Easing.quad), useNativeDriver: native }));
    r.start();
    return () => r.stop();
  }, [v, seed]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -h * 0.9] });
  const opacity = v.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 0.85, 0.5, 0] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', bottom: -20, left: `${seed.x}%`, opacity, transform: [{ translateY }, { rotate: `${seed.r}deg` }] }}>
      <Ionicons name="heart" size={seed.s} color={i % 3 ? '#FF4D80' : '#FFC83D'} />
    </Animated.View>
  );
}

function Photo({ uri, side, anim }) {
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [side * 260, side * 18] });
  const rotate = anim.interpolate({ inputRange: [0, 1], outputRange: [`${side * 24}deg`, `${side * 7}deg`] });
  return (
    <Animated.View style={[st.photo, { opacity: anim, transform: [{ translateX }, { rotate }] }]}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <LinearGradient colors={['transparent', 'rgba(20,3,11,0.35)']} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

export default function MatchOverlay() {
  const { newMatch, setNewMatch, me } = useSession();
  const router = useRouter();
  const { height } = useScreen();
  const left = useRef(new Animated.Value(0)).current;
  const right = useRef(new Animated.Value(0)).current;
  const heart = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);

  useEffect(() => {
    if (!newMatch) return;
    [left, right, heart, text].forEach((v) => v.setValue(0));
    setPct(0);
    Animated.parallel([
      Animated.spring(left, { toValue: 1, friction: 7, tension: 60, useNativeDriver: native }),
      Animated.spring(right, { toValue: 1, friction: 7, tension: 60, delay: 90, useNativeDriver: native }),
      Animated.spring(heart, { toValue: 1, friction: 4, tension: 120, delay: 420, useNativeDriver: native }),
      Animated.timing(text, { toValue: 1, duration: 420, delay: 560, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
    ]).start();
    const to = newMatch.other?.compat;
    if (to == null) return;
    const t0 = Date.now();
    const id = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 1400);
      setPct(Math.round(to * (1 - (1 - k) ** 3)));
      if (k === 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [newMatch, left, right, heart, text]);

  if (!newMatch) return null;
  const o = newMatch.other;
  const close = () => setNewMatch(null);
  const heartScale = heart.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const rise = text.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View style={st.wrap}>
        {o.photos?.[0] ? <Image source={{ uri: o.photos[0] }} blurRadius={Platform.OS === 'web' ? 0 : 50} style={[StyleSheet.absoluteFill, { opacity: 0.5 }, Platform.OS === 'web' && { filter: 'blur(50px) saturate(1.5)', transform: [{ scale: 1.3 }] }]} /> : null}
        <LinearGradient colors={['rgba(20,3,11,0.55)', 'rgba(122,13,44,0.75)', '#14030B']} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
        {[...Array(18)].map((_, i) => <Floater key={i} i={i} h={height} />)}

        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={st.x} hitSlop={10}>
          <Ionicons name="close" size={22} color="#fff" />
        </Pressable>

        <View style={{ alignItems: 'center', width: '100%', maxWidth: 420 }}>
          <View style={st.pair}>
            <Photo uri={me?.photos?.[0]?.url} side={-1} anim={left} />
            <Photo uri={o.photos?.[0]} side={1} anim={right} />
            <Animated.View style={[st.heart, { transform: [{ scale: heartScale }] }]}>
              <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.heartIn}>
                <Ionicons name="heart" size={34} color="#fff" />
              </LinearGradient>
            </Animated.View>
          </View>

          <Animated.View style={{ alignItems: 'center', width: '100%', opacity: text, transform: [{ translateY: rise }] }}>
            <Text style={st.kicker}>IT'S A MATCH</Text>
            <Text style={st.title}>You two <Text style={{ color: '#FFC83D' }}>clicked.</Text></Text>
            <Text style={st.sub}>You and {o.name} like each other.</Text>
            {o.compat != null ? (
              <View style={st.pct}><Ionicons name="sparkles" size={15} color="#3B2600" /><Text style={st.pctT}>{pct}% compatible</Text></View>
            ) : null}
            {newMatch.lastMessage ? (
              <View style={st.box}><Text style={st.boxT}>Your conversation has already started.</Text></View>
            ) : o.openingMove ? (
              <View style={st.box}>
                <Text style={st.boxK}>{o.name}'s opening move</Text>
                <Text style={st.boxQ}>“{o.openingMove}”</Text>
                <View style={st.timer}><Ionicons name={newMatch.expiresAt ? 'time-outline' : 'infinite'} size={14} color="#FFC83D" /><Text style={st.timerT}>{newMatch.expiresAt ? 'Answer within 24 hours to keep the match' : 'Introduced by your matchmaker: no clock, take your time'}</Text></View>
              </View>
            ) : null}
            <GradientButton title={newMatch.lastMessage ? 'Open chat' : 'Answer now'} icon="chatbubble-ellipses" style={{ width: '100%', marginTop: 6 }} onPress={() => { close(); router.push(`/chat/${newMatch.id}`); }} />
            <Pressable onPress={close} accessibilityRole="button" style={st.keep}><Text style={st.keepT}>Keep swiping</Text></Pressable>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#14030B', overflow: 'hidden' },
  x: { position: 'absolute', top: 54, right: 20, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)', zIndex: 3 },
  pair: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', height: 250, marginBottom: 18 },
  photo: { width: 150, height: 205, borderRadius: 26, overflow: 'hidden', backgroundColor: '#2E0F21', borderWidth: 3, borderColor: '#fff', marginHorizontal: -14, ...shadow('rgba(0,0,0,0.55)', 20, 40) },
  heart: { position: 'absolute', bottom: 6, alignSelf: 'center', zIndex: 2 },
  heartIn: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#fff', ...shadow('rgba(255,61,116,0.8)', 8, 30) },
  kicker: { color: '#FF9AB6', fontFamily: fonts.bold, fontSize: 13, letterSpacing: 3 },
  title: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 44, letterSpacing: -1.6, textAlign: 'center', marginTop: 6 },
  sub: { color: 'rgba(255,255,255,0.75)', fontFamily: fonts.body, fontSize: 16, marginTop: 4 },
  pct: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFC83D', borderRadius: 99, paddingVertical: 7, paddingHorizontal: 14, marginTop: 14, marginBottom: 14, ...shadow('rgba(255,200,61,0.45)', 8, 24) },
  pctT: { color: '#3B2600', fontFamily: fonts.bold, fontSize: 15 },
  box: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', borderRadius: 22, padding: 16, marginBottom: 14, width: '100%', alignItems: 'center' },
  boxT: { color: '#fff', fontFamily: fonts.medium, fontSize: 15, textAlign: 'center' },
  boxK: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.medium, fontSize: 13 },
  boxQ: { color: '#fff', fontFamily: fonts.display, fontSize: 19, textAlign: 'center', marginVertical: 6, lineHeight: 25 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  timerT: { color: '#FFC83D', fontFamily: fonts.bold, fontSize: 12.5 },
  keep: { paddingVertical: 14, marginTop: 4 },
  keepT: { color: 'rgba(255,255,255,0.8)', fontFamily: fonts.bold, fontSize: 15 },
});
