// The one upgrade prompt: shown whenever the API says a feature needs Plus or Black Ops.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { onUpgrade } from '../lib/upgrade';
import { fonts } from '../lib/theme';
import { GRAD, Squeeze, native, shadow } from './fancy';

export const GOLD = ['#FFE08A', '#FFC83D', '#E8A21F'];
export const INK = '#0B0507';

const PERKS = {
  plus: [
    ['infinite', 'Unlimited likes'],
    ['eye', 'See everyone who likes you'],
    ['arrow-undo', 'Rewind any swipe from the last hour'],
    ['moon', 'Incognito: only people you like see you'],
    ['flash', '5 Sparks a day and a monthly Boost'],
  ],
  blackops: [
    ['person', 'A personal matchmaker who calls you'],
    ['people', 'Three hand-picked introductions a week'],
    ['eye-off', 'Invisible, with photos blurred until you match'],
    ['notifications-off', 'Quiet notifications that never say who'],
    ['shield-checkmark', 'Verified members only, plus everything in Plus'],
  ],
};

export function PlanBadge({ plan, small }) {
  if (plan === 'blackops') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: INK, borderWidth: 1, borderColor: '#FFC83D', borderRadius: 99, paddingHorizontal: small ? 8 : 10, paddingVertical: small ? 2 : 4 }}>
        <Ionicons name="diamond" size={small ? 10 : 12} color="#FFC83D" />
        <Text style={{ color: '#FFC83D', fontFamily: fonts.bold, fontSize: small ? 10 : 12, letterSpacing: 1 }}>BLACK OPS</Text>
      </View>
    );
  }
  if (plan === 'plus') {
    return (
      <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 99, paddingHorizontal: small ? 8 : 10, paddingVertical: small ? 2 : 4 }}>
        <Ionicons name="add-circle" size={small ? 10 : 12} color="#fff" />
        <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: small ? 10 : 12, letterSpacing: 1 }}>PLUS</Text>
      </LinearGradient>
    );
  }
  return null;
}

export function UpgradeHost() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ask, setAsk] = useState(null);
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => onUpgrade((plan, message) => setAsk({ plan, message })), []);
  useEffect(() => {
    if (!ask) return;
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [ask, rise]);

  if (!ask) return null;
  const ops = ask.plan === 'blackops';
  const close = () => setAsk(null);
  const go = () => { close(); router.push(ops ? '/black-ops' : '/membership?plan=plus'); };
  const y = rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(8,1,4,0.72)' }} onPress={close} accessibilityLabel="Close" />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', opacity: rise, transform: [{ translateY: y }] }}>
        <View style={[{ width: '100%', maxWidth: 520, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: 'hidden', borderWidth: 1, borderBottomWidth: 0, borderColor: ops ? 'rgba(255,200,61,0.45)' : 'rgba(255,77,128,0.4)' }, shadow(ops ? 'rgba(255,200,61,0.25)' : 'rgba(255,61,116,0.4)', -10, 50)]}>
          <LinearGradient colors={ops ? ['#1E1405', INK, INK] : ['#4A0B24', '#1E0612', '#14030B']} style={{ padding: 22, paddingBottom: 22 + insets.bottom }}>
            <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.2)', marginBottom: 18 }} />
            <PlanBadge plan={ops ? 'blackops' : 'plus'} />
            <Text style={{ color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 28, letterSpacing: -0.8, marginTop: 12 }}>
              {ops ? 'Discreet. Assisted. ' : 'Do more with '}<Text style={{ color: ops ? '#FFC83D' : '#FF9AB6' }}>{ops ? 'Yours.' : 'Plus.'}</Text>
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.72)', fontFamily: fonts.body, fontSize: 15, lineHeight: 21, marginTop: 6 }}>{ask.message}</Text>
            <View style={{ gap: 10, marginTop: 18, marginBottom: 22 }}>
              {PERKS[ops ? 'blackops' : 'plus'].map(([icon, label]) => (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: ops ? 'rgba(255,200,61,0.12)' : 'rgba(255,77,128,0.16)' }}>
                    <Ionicons name={icon} size={16} color={ops ? '#FFC83D' : '#FF9AB6'} />
                  </View>
                  <Text style={{ color: '#fff', fontFamily: fonts.medium, fontSize: 15, flex: 1 }}>{label}</Text>
                </View>
              ))}
            </View>
            <Squeeze onPress={go} label={ops ? 'See Black Ops' : 'See Plus'} scaleTo={0.97} style={{ borderRadius: 99 }}>
              <LinearGradient colors={ops ? GOLD : GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 54, borderRadius: 99, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
                <Text style={{ color: ops ? '#2A1A00' : '#fff', fontFamily: fonts.bold, fontSize: 16 }}>{ops ? 'See Black Ops' : 'See Plus'}</Text>
                <Ionicons name="arrow-forward" size={18} color={ops ? '#2A1A00' : '#fff'} />
              </LinearGradient>
            </Squeeze>
            <Pressable onPress={close} accessibilityRole="button" style={{ padding: 14, alignItems: 'center' }}>
              <Text style={{ color: 'rgba(255,255,255,0.6)', fontFamily: fonts.bold }}>Not now</Text>
            </Pressable>
          </LinearGradient>
        </View>
      </Animated.View>
    </Modal>
  );
}
