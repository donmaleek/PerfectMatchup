import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import { useScreen } from '../lib/screen';
import { LinearGradient } from 'expo-linear-gradient';
import { IconButton, Verified } from './ui';
import { fonts } from '../lib/theme';

const native = Platform.OS !== 'web';
const SWIPE_X = 110;
const SWIPE_UP = 120;

/**
 * One profile card. Drag right to like, left to pass, up to Spark; tap a side to change photo.
 * The parent calls ref.current.fling('like' | 'pass' | 'spark') for the buttons.
 */
const SwipeCard = forwardRef(function SwipeCard({ profile: p, top, onSwipe, onInfo }, ref) {
  const { width } = useScreen();
  const pos = useRef(new Animated.ValueXY()).current;
  const [photo, setPhoto] = useState(0);
  const cardW = useRef(width);
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;

  const fling = (kind) => {
    const to = kind === 'spark' ? { x: 0, y: -1200 } : { x: (kind === 'like' ? 1 : -1) * (width + 200), y: 40 };
    Animated.timing(pos, { toValue: to, duration: 260, useNativeDriver: native }).start(() => onSwipeRef.current(kind));
  };
  useImperativeHandle(ref, () => ({ fling }));

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4,
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (e, g) => {
        if (g.dx > SWIPE_X) return fling('like');
        if (g.dx < -SWIPE_X) return fling('pass');
        if (g.dy < -SWIPE_UP && Math.abs(g.dx) < SWIPE_X) return fling('spark');
        if (Math.abs(g.dx) < 6 && Math.abs(g.dy) < 6) {
          const x = e.nativeEvent.locationX;
          setPhoto((i) => {
            const n = p.photos.length || 1;
            return x > cardW.current / 2 ? Math.min(i + 1, n - 1) : Math.max(i - 1, 0);
          });
        }
        Animated.spring(pos, { toValue: { x: 0, y: 0 }, friction: 6, useNativeDriver: native }).start();
      },
    })
  ).current;

  const rotate = pos.x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-16deg', '0deg', '16deg'] });
  const likeO = pos.x.interpolate({ inputRange: [0, 100], outputRange: [0, 1], extrapolate: 'clamp' });
  const nopeO = pos.x.interpolate({ inputRange: [-100, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const sparkO = pos.y.interpolate({ inputRange: [-140, -20], outputRange: [1, 0], extrapolate: 'clamp' });
  const caption = photo === 1 && p.prompts[0] ? `“${p.prompts[0].a}”` : photo === 2 && p.tags.length ? p.tags.join(' · ') : [p.job, p.distanceKm != null ? `${p.distanceKm} km away` : null].filter(Boolean).join(' · ');

  return (
    <Animated.View
      onLayout={(e) => { cardW.current = e.nativeEvent.layout.width; }}
      {...(top ? pan.panHandlers : {})}
      style={[st.card, top ? { transform: [...pos.getTranslateTransform(), { rotate }] } : { transform: [{ scale: 0.95 }, { translateY: 12 }] }]}
    >
      {p.photos[photo] ? <Image source={{ uri: p.photos[photo] }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <View style={st.bars}>
        {p.photos.map((_, i) => <View key={i} style={[st.bar, i === photo && { backgroundColor: '#fff' }]} />)}
      </View>
      <LinearGradient colors={['transparent', 'rgba(20,3,11,0.55)', 'rgba(20,3,11,0.96)']} locations={[0, 0.45, 1]} style={st.shade} pointerEvents="none" />
      <LinearGradient colors={['rgba(20,3,11,0.45)', 'transparent']} style={st.topShade} pointerEvents="none" />
      {top ? (
        <>
          <Animated.Text style={[st.stamp, st.like, { opacity: likeO }]}>LIKE</Animated.Text>
          <Animated.Text style={[st.stamp, st.nope, { opacity: nopeO }]}>NOPE</Animated.Text>
          <Animated.Text style={[st.stamp, st.spark, { opacity: sparkO }]}>SPARK</Animated.Text>
        </>
      ) : null}
      <View style={st.meta} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={st.name}>{p.name} <Text style={st.age}>{p.age}</Text></Text>
          {p.verified ? <Verified size={22} /> : null}
        </View>
        {caption ? <Text style={st.cap} numberOfLines={2}>{caption}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingRight: 52 }}>
          {p.compat != null ? <Text style={[st.chip, st.match]}>✦ {p.compat}% match</Text> : null}
          {p.tags.slice(0, 2).map((t) => <Text key={t} style={st.chip}>{t}</Text>)}
        </View>
      </View>
      {top ? <IconButton icon="chevron-up" label={`Open ${p.name}'s full profile`} onPress={onInfo} color="#fff" bg="rgba(255,255,255,.16)" size={44} style={[st.info, { borderWidth: 1, borderColor: 'rgba(255,255,255,.25)' }]} /> : null}
    </Animated.View>
  );
});

export default SwipeCard;

const st = StyleSheet.create({
  card: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 32, overflow: 'hidden', backgroundColor: '#2E0F21', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', ...(Platform.OS === 'web' ? { boxShadow: '0 30px 60px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,77,128,0.08)' } : { shadowColor: '#000', shadowOffset: { width: 0, height: 20 }, shadowRadius: 30, shadowOpacity: 0.5, elevation: 12 }) },
  bars: { position: 'absolute', top: 12, left: 14, right: 14, flexDirection: 'row', gap: 5, zIndex: 2 },
  topShade: { position: 'absolute', left: 0, right: 0, top: 0, height: 90 },
  bar: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.35)' },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%' },
  meta: { position: 'absolute', left: 16, right: 16, bottom: 16 },
  name: { color: '#fff', fontSize: 34, fontFamily: fonts.displayHeavy, letterSpacing: -1 },
  age: { fontSize: 26, fontFamily: fonts.body, letterSpacing: 0 },
  cap: { color: '#fff', opacity: 0.92, fontSize: 15, fontFamily: fonts.medium, marginTop: 4, marginBottom: 10 },
  chip: { color: '#fff', fontSize: 13, fontFamily: fonts.medium, paddingVertical: 6, paddingHorizontal: 11, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,.18)', overflow: 'hidden' },
  match: { backgroundColor: '#FFC83D', borderColor: '#FFC83D', color: '#3B2600', fontFamily: fonts.bold },
  info: { position: 'absolute', right: 14, bottom: 16 },
  stamp: { position: 'absolute', top: 52, fontSize: 36, fontFamily: fonts.displayHeavy, letterSpacing: 2, paddingHorizontal: 16, paddingVertical: 4, borderWidth: 4, borderRadius: 16, overflow: 'hidden' },
  like: { left: 22, color: '#5CFF9D', borderColor: '#5CFF9D', backgroundColor: 'rgba(20,60,35,0.35)', transform: [{ rotate: '-14deg' }] },
  nope: { right: 22, color: '#FF5A6E', borderColor: '#FF5A6E', backgroundColor: 'rgba(70,10,20,0.35)', transform: [{ rotate: '14deg' }] },
  spark: { alignSelf: 'center', top: undefined, bottom: 180, color: '#FFC83D', borderColor: '#FFC83D', backgroundColor: 'rgba(60,40,0,0.35)' },
});
