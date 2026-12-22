// Signature pieces of the Perfect Matchup look: wordmark, gradient rings, glass cards, the floating tab bar.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { brand, fonts, useTheme } from '../lib/theme';

export const native = Platform.OS !== 'web';
export const MARK = require('../../assets/mark.png');
export const GRAD = ['#FF4D80', brand, '#B0123F'];
export const shadow = (color, y, r, o = 0.5) => (Platform.OS === 'web' ? { boxShadow: `0 ${y}px ${r}px ${color}` } : { shadowColor: color, shadowOffset: { width: 0, height: y }, shadowRadius: r / 2, shadowOpacity: o, elevation: Math.min(12, Math.round(r / 4)) });

export function Wordmark({ size = 21 }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="header" accessibilityLabel="Perfect Matchup">
      <Image source={MARK} style={{ width: size * 1.7, height: size * 1.7, marginRight: -2 }} resizeMode="contain" accessibilityIgnoresInvertColors />
      <Text style={{ color: '#fff', fontFamily: fonts.displayHeavy, fontSize: size, letterSpacing: -0.6 }}>perfect<Text style={{ color: '#FF9AB6' }}> match</Text></Text>
      <View style={{ backgroundColor: '#FFC83D', borderRadius: 8, borderBottomLeftRadius: 3, paddingHorizontal: 6, paddingVertical: 1, marginLeft: -5, marginTop: -size * 0.55, transform: [{ rotate: '-6deg' }] }}>
        <Text style={{ color: '#3B2600', fontFamily: fonts.bold, fontSize: size * 0.6 }}>up</Text>
      </View>
    </View>
  );
}

/** Big screen title with an optional gold or pink accent word and a line under it. */
export function Title({ children, accent, sub, right, style }) {
  const c = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 14 }, style]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 34, letterSpacing: -1.2, lineHeight: 38 }}>
          {children}{accent ? <Text style={{ color: c.spark }}> {accent}</Text> : null}
        </Text>
        {sub ? <Text style={{ color: c.mute, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, marginTop: 6 }}>{sub}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Eyebrow({ children, color, style }) {
  const c = useTheme();
  return <Text style={[{ color: color || c.spark, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 10 }, style]}>{children}</Text>;
}

/** Translucent card with a hairline border. */
export function Glass({ children, style, glow }) {
  const c = useTheme();
  return <View style={[{ backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', borderRadius: 24, padding: 16 }, glow && { borderColor: 'rgba(255,77,128,0.45)', ...shadow('rgba(255,61,116,0.35)', 12, 34, 0.35) }, style]}>{children}</View>;
}

/** Photo in a gradient ring (gold when urgent or special). */
export function RingAvatar({ uri, size = 64, gold, dim, children }) {
  const colors = gold ? ['#FFE08A', '#FFC83D', '#FF8A3D'] : dim ? ['#4A2236', '#4A2236'] : ['#FFC83D', '#FF4D80', brand];
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size + 8, height: size + 8, borderRadius: (size + 8) / 2, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size + 2, height: size + 2, borderRadius: (size + 2) / 2, backgroundColor: '#14030B', alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: size - 2, height: size - 2, borderRadius: (size - 2) / 2, overflow: 'hidden', backgroundColor: '#2E0F21' }}>
          {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} /> : <Ionicons name="person" size={size * 0.55} color="#C3A2B0" style={{ alignSelf: 'center', marginTop: size * 0.18 }} />}
        </View>
      </View>
      {children}
    </LinearGradient>
  );
}

/** A soft raspberry glow drifting behind a screen. */
export function Ambient({ photo, opacity = 0.42 }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const r = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 9000, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    r.start();
    return () => r.stop();
  }, [v]);
  const tx = v.interpolate({ inputRange: [0, 1], outputRange: [-30, 30] });
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]} pointerEvents="none">
      {photo ? <Image source={{ uri: photo }} blurRadius={Platform.OS === 'web' ? 0 : 40} style={[StyleSheet.absoluteFill, { opacity }, Platform.OS === 'web' && { filter: 'blur(48px) saturate(1.4)', transform: [{ scale: 1.25 }] }]} resizeMode="cover" /> : null}
      <Animated.View style={{ position: 'absolute', width: 420, height: 420, borderRadius: 210, top: -160, right: -140, backgroundColor: 'rgba(255,61,116,0.22)', transform: [{ translateX: tx }], ...(Platform.OS === 'web' ? { filter: 'blur(60px)' } : {}) }} />
      <LinearGradient colors={['rgba(20,3,11,0.35)', 'rgba(20,3,11,0.75)', '#14030B']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** Press feedback: a quick springy squeeze. */
export function Squeeze({ onPress, children, style, box, label, disabled, scaleTo = 0.92, ...rest }) {
  const v = useRef(new Animated.Value(1)).current;
  const to = (x) => Animated.spring(v, { toValue: x, friction: 5, tension: 260, useNativeDriver: native }).start();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} onPressIn={() => to(scaleTo)} onPressOut={() => to(1)} style={box} {...rest}>
      <Animated.View style={[{ transform: [{ scale: v }] }, box && { flex: 1 }, style, disabled && { opacity: 0.35 }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function GradientButton({ title, icon, onPress, small, style, loading }) {
  return (
    <Squeeze onPress={onPress} disabled={loading} label={title} scaleTo={0.97} style={[{ borderRadius: 99 }, shadow('rgba(255,61,116,0.55)', 12, 30), style]}>
      <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: small ? 42 : 54, borderRadius: 99, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: small ? 16 : 22 }}>
        {icon ? <Ionicons name={icon} size={small ? 16 : 19} color="#fff" /> : null}
        <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: small ? 14 : 16 }}>{loading ? 'One moment…' : title}</Text>
      </LinearGradient>
    </Squeeze>
  );
}

/* ---------- the floating glass tab bar ---------- */
const ICONS = { index: 'flame', picks: 'grid', chats: 'chatbubbles', vibe: 'pulse', profile: 'person' };
function TabItem({ route, label, focused, onPress, badge }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => { Animated.spring(v, { toValue: focused ? 1 : 0, friction: 7, tension: 120, useNativeDriver: native }).start(); }, [focused, v]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const lift = v.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  return (
    <Pressable onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label} style={tb.item}>
      <Animated.View style={[tb.bubble, { opacity: v, transform: [{ scale }] }]}>
        <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} />
      </Animated.View>
      <Animated.View style={{ alignItems: 'center', transform: [{ translateY: lift }] }}>
        <Ionicons name={focused ? ICONS[route] : `${ICONS[route]}-outline`} size={22} color={focused ? '#fff' : 'rgba(255,255,255,0.55)'} />
        <Text style={[tb.label, { color: focused ? '#fff' : 'rgba(255,255,255,0.5)' }]}>{label}</Text>
      </Animated.View>
      {badge ? <View style={tb.badge}><Text style={tb.badgeT}>{badge > 9 ? '9+' : badge}</Text></View> : null}
    </Pressable>
  );
}

export function TabBar({ state, descriptors, navigation, unread }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  return (
    <View pointerEvents="box-none" style={[tb.wrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <View style={tb.bar}>
        {state.routes.map((r, i) => {
          const focused = state.index === i;
          const label = descriptors?.[r.key]?.options?.title ?? r.name;
          const onPress = () => {
            if (focused) return;
            const e = navigation?.emit?.({ type: 'tabPress', target: r.key, canPreventDefault: true });
            if (e?.defaultPrevented) return;
            if (navigation?.navigate) navigation.navigate(r.name);
            else router.navigate(r.name === 'index' ? '/' : `/${r.name}`);
          };
          return <TabItem key={r.key} route={r.name} label={label} focused={focused} onPress={onPress} badge={r.name === 'chats' ? unread : 0} />;
        })}
      </View>
    </View>
  );
}

const tb = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: 12 },
  bar: { flexDirection: 'row', width: '100%', maxWidth: 480, padding: 6, borderRadius: 28, backgroundColor: 'rgba(30,8,20,0.92)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', ...shadow('rgba(0,0,0,0.6)', 14, 40, 0.6), ...(Platform.OS === 'web' ? { backdropFilter: 'blur(18px)' } : {}) },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 56 },
  bubble: { position: 'absolute', top: 2, bottom: 2, left: 4, right: 4, borderRadius: 18, ...shadow('rgba(255,61,116,0.55)', 6, 18) },
  label: { fontFamily: fonts.bold, fontSize: 11, marginTop: 3 },
  badge: { position: 'absolute', top: 4, right: '22%', minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: '#FFC83D', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1E0814' },
  badgeT: { color: '#3B2600', fontFamily: fonts.bold, fontSize: 10 },
});
/** Space to leave at the bottom of tab screens so content clears the floating bar. */
export const TAB_SPACE = 104;
