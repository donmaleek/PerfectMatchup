import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useScreen } from '../lib/screen';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, SITE_URL } from '../lib/api';
import { useSession } from '../lib/session';
import { initialMode } from '../lib/handoff';
import { brand, fonts } from '../lib/theme';

// The sign-in screen is always the dark, cinematic look of the website, whatever the system theme.
const K = { night: '#14030B', wine: '#3A0718', glow: '#FF3D74', spark: '#FFC83D', sparkInk: '#3B2600', ink: '#FFFFFF', mute: 'rgba(255,255,255,0.62)', line: 'rgba(255,255,255,0.13)', field: 'rgba(255,255,255,0.06)', danger: '#FF6B7D' };
const native = Platform.OS !== 'web';
const GENDERS = [['woman', 'Woman', 'female-outline'], ['man', 'Man', 'male-outline'], ['nonbinary', 'Non-binary', 'male-female-outline']];
const STEPS = ['About you', 'Your birthday', 'Who you want to meet'];

// Demo photos (Unsplash License, posed by models).
const PHOTOS = [
  require('../../assets/people/zoe.jpg'), require('../../assets/people/leo.jpg'), require('../../assets/people/amara.jpg'),
  require('../../assets/people/kwame.jpg'), require('../../assets/people/hana.jpg'), require('../../assets/people/malik.jpg'),
  require('../../assets/people/sofia.jpg'), require('../../assets/people/marcus.jpg'), require('../../assets/people/priya.jpg'),
  require('../../assets/people/daniel.jpg'), require('../../assets/people/elena.jpg'), require('../../assets/people/jay.jpg'),
];

/* ---------- the drifting wall of faces behind the form ---------- */
function PhotoWall({ height }) {
  const { width } = useScreen();
  const cols = width > 900 ? 6 : width > 600 ? 4 : 3;
  const gap = 10;
  const tileW = Math.min(190, (Math.min(width, 1200) - gap * (cols + 1)) / cols);
  const tileH = tileW * 1.3;
  const per = 4;
  const loopH = per * (tileH + gap);
  const anims = useRef([...Array(6)].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const runs = anims.map((a, i) => Animated.loop(Animated.timing(a, { toValue: 1, duration: 26000 + i * 5000, easing: Easing.linear, useNativeDriver: native })));
    runs.forEach((r) => r.start());
    return () => runs.forEach((r) => r.stop());
  }, [anims]);
  return (
    <View style={{ height, overflow: 'hidden' }} pointerEvents="none">
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap, transform: [{ rotate: '-8deg' }, { scale: 1.18 }], marginTop: -tileH * 0.6 }}>
        {[...Array(cols)].map((_, ci) => {
          const list = [...Array(per)].map((__, k) => PHOTOS[(ci * per + k * 5) % PHOTOS.length]);
          const up = ci % 2 === 0;
          const translateY = anims[ci].interpolate({ inputRange: [0, 1], outputRange: up ? [0, -loopH] : [-loopH, 0] });
          return (
            <Animated.View key={ci} style={{ gap, transform: [{ translateY }], marginTop: ci % 2 ? tileH * 0.45 : 0 }}>
              {[...list, ...list, ...list].map((src, k) => (
                <Image key={k} source={src} style={{ width: tileW, height: tileH, borderRadius: 20, opacity: 0.92 }} resizeMode="cover" />
              ))}
            </Animated.View>
          );
        })}
      </View>
      <LinearGradient colors={['rgba(20,3,11,0.55)', 'rgba(20,3,11,0.15)', 'rgba(20,3,11,0.7)', K.night]} locations={[0, 0.35, 0.75, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(216,27,79,0.32)', 'rgba(216,27,79,0)']} locations={[0.1, 0.62, 0.98]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/* ---------- small floating cards over the wall ---------- */
function Floaty({ delay = 0, style, children }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const r = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 2600, delay, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    r.start();
    return () => r.stop();
  }, [v, delay]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', transform: [{ translateY }] }, style]}>{children}</Animated.View>;
}

/* ---------- the heart that beats next to the wordmark ---------- */
// Back to the website home: same tab on the web, the browser on phones.
function goHome() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.assign(`${SITE_URL}/`);
  else Linking.openURL(`${SITE_URL}/`);
}

function Beat() {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const r = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1.18, duration: 160, useNativeDriver: native }),
      Animated.timing(v, { toValue: 1, duration: 160, useNativeDriver: native }),
      Animated.timing(v, { toValue: 1.1, duration: 160, useNativeDriver: native }),
      Animated.timing(v, { toValue: 1, duration: 260, useNativeDriver: native }),
      Animated.delay(1400),
    ]));
    r.start();
    return () => r.stop();
  }, [v]);
  return (
    <Animated.View style={{ transform: [{ scale: v }] }}>
      <Image source={require('../../assets/mark.png')} style={{ width: 52, height: 52 }} resizeMode="contain" />
    </Animated.View>
  );
}

/* ---------- dark glass input with focus glow ---------- */
function Input({ icon, label, right, error, style, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={st.label}>{label}</Text>
      <View style={[st.field, focus && st.fieldOn, error && { borderColor: K.danger }, style]}>
        <Ionicons name={icon} size={19} color={focus ? '#FF9AB6' : K.mute} />
        <TextInput
          {...props}
          placeholderTextColor="rgba(255,255,255,0.35)"
          onFocus={(e) => { setFocus(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); props.onBlur?.(e); }}
          style={[st.input, Platform.OS === 'web' && { outlineStyle: 'none' }]}
        />
        {right}
      </View>
    </View>
  );
}

function Choice({ label, icon, on, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={({ pressed }) => [st.choice, on && st.choiceOn, pressed && { transform: [{ scale: 0.97 }] }]}>
      {on ? <LinearGradient colors={['#FF4D80', brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 18 }]} /> : null}
      <Ionicons name={icon} size={22} color={on ? '#fff' : '#FF9AB6'} />
      <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 15, marginTop: 6 }}>{label}</Text>
      {on ? <View style={st.tick}><Ionicons name="checkmark" size={13} color={brand} /></View> : null}
    </Pressable>
  );
}

function GlowButton({ title, icon = 'arrow-forward', onPress, loading, style }) {
  return (
    <Pressable onPress={onPress} disabled={loading} accessibilityRole="button" style={({ pressed }) => [{ borderRadius: 99, transform: [{ scale: pressed ? 0.98 : 1 }] }, st.glow, style]}>
      <LinearGradient colors={['#FF4D80', brand, '#B0123F']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.btn}>
        <Text style={{ color: '#fff', fontFamily: fonts.bold, fontSize: 17 }}>{loading ? 'One moment…' : title}</Text>
        {loading ? null : <View style={st.btnIcon}><Ionicons name={icon} size={17} color="#fff" /></View>}
      </LinearGradient>
    </Pressable>
  );
}

const strength = (p) => {
  if (!p) return [0, ''];
  if (p.length < 8) return [1, 'Too short'];
  let n = 1 + (/\d/.test(p) ? 1 : 0) + (/[a-z]/.test(p) && /[A-Z]/.test(p) ? 1 : 0) + (/[^A-Za-z0-9]/.test(p) || p.length >= 12 ? 1 : 0);
  n = Math.min(4, n);
  return [n, ['', 'Too short', 'Okay', 'Good', 'Strong'][n]];
};
const fmtDate = (t) => {
  const d = t.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join('-');
};
const ageOf = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const b = new Date(`${s}T00:00:00`);
  if (Number.isNaN(b.getTime())) return null;
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};

export default function SignIn() {
  const { signIn } = useSession();
  const insets = useSafeAreaInsets();
  const { height, width: screenW } = useScreen();
  const [mode, setMode] = useState(initialMode);
  const [step, setStep] = useState(0);
  const [f, setF] = useState({ email: '', password: '', name: '', birthdate: '', gender: '', interestedIn: [], code: '' });
  const [showPw, setShowPw] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => { setErr(''); setF((x) => ({ ...x, [k]: v })); };

  // Sliding highlight under the mode switch, and a fade-slide whenever the form changes.
  const [segW, setSegW] = useState(0);
  const pill = useRef(new Animated.Value(0)).current;
  const swap = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pill, { toValue: mode === 'register' ? 0 : 1, useNativeDriver: native, friction: 8, tension: 70 }).start();
  }, [mode, pill]);
  useEffect(() => {
    swap.setValue(0);
    Animated.timing(swap, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [mode, step, resetSent, swap]);
  const fail = (m) => {
    setErr(m);
    shake.setValue(0);
    Animated.sequence([-1, 1, -0.6, 0.6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 60, useNativeDriver: native }))).start();
  };

  const age = ageOf(f.birthdate);
  const [pwScore, pwLabel] = strength(f.password);

  const go = (m) => { setMode(m); setStep(0); setErr(''); };
  const next = () => {
    setErr('');
    if (step === 0) {
      if (!f.name.trim()) return fail('What should we call you?');
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return fail('Enter a valid email address');
      if (f.password.length < 8) return fail('Use at least 8 characters for your password');
    }
    if (step === 1) {
      if (age == null) return fail('Enter your birthday as YYYY-MM-DD');
      if (age < 18) return fail('Perfect Matchup is for adults 18 and over');
      if (age > 120) return fail('Check the year of your birthday');
      if (!f.gender) return fail('Choose how you identify');
    }
    setStep((s) => s + 1);
  };

  const submit = async () => {
    setErr('');
    if (mode === 'register' && !f.interestedIn.length) return fail('Choose who you would like to meet');
    setBusy(true);
    try {
      if (mode === 'forgot') {
        if (!resetSent) {
          await api('/auth/forgot', { method: 'POST', body: { email: f.email } });
          setResetSent(true);
          return;
        }
        return await signIn(await api('/auth/reset', { method: 'POST', body: { email: f.email, code: f.code, password: f.password } }));
      }
      const res = mode === 'register'
        ? await api('/auth/register', { method: 'POST', body: { ...f, email: f.email.trim(), name: f.name.trim() } })
        : await api('/auth/login', { method: 'POST', body: { email: f.email.trim(), password: f.password } });
      await signIn(res);
    } catch (e) {
      fail(e.message);
    } finally {
      setBusy(false);
    }
  };

  const eye = (
    <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPw ? 'Hide password' : 'Show password'}>
      <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={20} color={K.mute} />
    </Pressable>
  );
  const pwField = (label) => (
    <Input icon="lock-closed-outline" label={label} value={f.password} onChangeText={set('password')} secureTextEntry={!showPw} right={eye}
      autoComplete={mode === 'login' ? 'password' : 'new-password'} textContentType={mode === 'login' ? 'password' : 'newPassword'}
      placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'} onSubmitEditing={mode === 'login' ? submit : undefined} />
  );
  const wallH = Math.min(440, Math.max(300, height * 0.46));
  const formStyle = {
    opacity: swap,
    transform: [
      { translateY: swap.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
      { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-10, 10] }) },
    ],
  };

  return (
    <View style={{ flex: 1, backgroundColor: K.night }}>
      <StatusBar style="light" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          <View>
            <PhotoWall height={wallH} />
            <Floaty style={{ top: wallH * 0.3, left: '7%' }}>
              <View style={st.chip}><Ionicons name="sparkles" size={14} color={K.sparkInk} /><Text style={st.chipT}>94% match</Text></View>
            </Floaty>
            <Floaty delay={900} style={{ top: wallH * 0.48, right: '6%' }}>
              <View style={[st.chip, { backgroundColor: '#fff' }]}><Ionicons name="heart" size={14} color={brand} /><Text style={[st.chipT, { color: brand }]}>It's a match</Text></View>
            </Floaty>
            <View style={{ position: 'absolute', top: insets.top + 18, left: 0, right: 0, alignItems: 'center' }}>
              <View style={st.brandRow}>
                <Pressable onPress={goHome} accessibilityRole="link" accessibilityLabel="Back to home" hitSlop={8}
                  style={({ hovered, pressed }) => [st.home, (hovered || pressed) && st.homeOn]}>
                  <Ionicons name="arrow-back" size={18} color="#fff" />
                </Pressable>
                <Pressable onPress={goHome} accessibilityRole="link" accessibilityLabel="Perfect Matchup home"
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 10 }, pressed && { opacity: 0.8 }]}>
                  <Beat />
                  <Text style={[st.word, screenW < 360 && { fontSize: 18 }]}>perfect<Text style={{ color: '#FF9AB6' }}> match</Text></Text>
                  <View style={st.up}><Text style={[st.upT, screenW < 360 && { fontSize: 12 }]}>up ↑</Text></View>
                </Pressable>
              </View>
            </View>
          </View>

          <View style={st.body}>
            <Text style={st.h1}>Match up.{'\n'}Then <Text style={{ color: K.spark }}>meet up.</Text></Text>
            <Text style={st.lead}>Real compatibility, conversations that start themselves, and dates you actually go on.</Text>

            <View style={st.card}>
              <View style={st.seg} onLayout={(e) => setSegW((e.nativeEvent.layout.width - 8) / 2)} accessibilityRole="tablist">
                {segW ? (
                  <Animated.View style={[st.segPill, { width: segW, transform: [{ translateX: pill.interpolate({ inputRange: [0, 1], outputRange: [0, segW] }) }] }]}>
                    <LinearGradient colors={['#FF4D80', brand]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 99 }]} />
                  </Animated.View>
                ) : null}
                {[['register', 'Create account'], ['login', 'Sign in']].map(([k, l]) => {
                  const on = mode === k || (k === 'login' && mode === 'forgot');
                  return (
                    <Pressable key={k} onPress={() => go(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={st.segBtn}>
                      <Text style={{ color: on ? '#fff' : K.mute, fontFamily: fonts.bold, fontSize: 15 }}>{l}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Animated.View style={formStyle}>
                {mode === 'register' ? (
                  <>
                    <View style={st.stepTop}>
                      <Text style={st.stepN}>Step {step + 1} of 3</Text>
                      <Text style={st.stepName}>{STEPS[step]}</Text>
                    </View>
                    <View style={st.bars}>
                      {STEPS.map((_, i) => <View key={i} style={[st.bar, i <= step && { backgroundColor: i === step ? K.spark : '#FF4D80' }]} />)}
                    </View>

                    {step === 0 ? (
                      <>
                        <Input icon="person-outline" label="First name" value={f.name} onChangeText={set('name')} placeholder="What your matches will see" autoComplete="given-name" textContentType="givenName" />
                        <Input icon="mail-outline" label="Email" value={f.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
                        {pwField('Password')}
                        {f.password ? (
                          <View style={st.meterRow}>
                            <View style={st.meter}>{[1, 2, 3, 4].map((i) => <View key={i} style={[st.meterBar, i <= pwScore && { backgroundColor: ['', K.danger, K.spark, '#7CE0A3', '#2FD27F'][pwScore] }]} />)}</View>
                            <Text style={st.meterT}>{pwLabel}</Text>
                          </View>
                        ) : null}
                      </>
                    ) : null}

                    {step === 1 ? (
                      <>
                        <Input icon="calendar-outline" label="Birthday" value={f.birthdate} onChangeText={(t) => set('birthdate')(fmtDate(t))} placeholder="YYYY-MM-DD" keyboardType="number-pad" maxLength={10}
                          right={age != null && age >= 18 && age <= 120 ? <View style={st.age}><Text style={st.ageT}>{age}</Text></View> : null} />
                        <Text style={st.label}>I am a</Text>
                        <View style={st.choices}>{GENDERS.map(([k, l, ic]) => <Choice key={k} label={l} icon={ic} on={f.gender === k} onPress={() => set('gender')(k)} />)}</View>
                        <Text style={st.hint}>Only your age shows on your profile, never your birthday.</Text>
                      </>
                    ) : null}

                    {step === 2 ? (
                      <>
                        <Text style={st.label}>I want to meet</Text>
                        <View style={st.choices}>
                          {GENDERS.map(([k, l, ic]) => (
                            <Choice key={k} label={l} icon={ic} on={f.interestedIn.includes(k)} onPress={() => set('interestedIn')(f.interestedIn.includes(k) ? f.interestedIn.filter((x) => x !== k) : [...f.interestedIn, k])} />
                          ))}
                        </View>
                        <Text style={st.hint}>Pick as many as you like. You can change this any time.</Text>
                      </>
                    ) : null}
                  </>
                ) : null}

                {mode === 'login' ? (
                  <>
                    <Text style={st.welcome}>Welcome back <Text style={{ color: '#FF9AB6' }}>♥</Text></Text>
                    <Text style={[st.hint, { marginTop: 0, marginBottom: 16 }]}>Your matches missed you.</Text>
                    <Input icon="mail-outline" label="Email" value={f.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
                    {pwField('Password')}
                  </>
                ) : null}

                {mode === 'forgot' ? (
                  <>
                    <Text style={st.welcome}>Reset your password</Text>
                    <Text style={[st.hint, { marginTop: 0, marginBottom: 16 }]}>{resetSent ? `If ${f.email} has an account, we emailed it a 6-digit code. Enter it with a new password.` : 'Enter your email and we will send you a code.'}</Text>
                    <Input icon="mail-outline" label="Email" value={f.email} onChangeText={set('email')} placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
                    {resetSent ? (
                      <>
                        <Input icon="keypad-outline" label="Code" value={f.code} onChangeText={set('code')} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} autoComplete="one-time-code" textContentType="oneTimeCode" />
                        {pwField('New password')}
                      </>
                    ) : null}
                  </>
                ) : null}

                {err ? (
                  <View style={st.err} accessibilityRole="alert">
                    <Ionicons name="alert-circle" size={18} color={K.danger} />
                    <Text style={st.errT}>{err}</Text>
                  </View>
                ) : null}

                {mode === 'register' ? (
                  <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 4 }}>
                    {step > 0 ? (
                      <Pressable onPress={() => { setErr(''); setStep((s) => s - 1); }} style={st.back} accessibilityRole="button" accessibilityLabel="Back">
                        <Ionicons name="arrow-back" size={20} color="#fff" />
                      </Pressable>
                    ) : null}
                    <GlowButton style={{ flex: 1 }} title={step < 2 ? 'Continue' : 'Create my account'} icon={step < 2 ? 'arrow-forward' : 'heart'} onPress={step < 2 ? next : submit} loading={busy} />
                  </View>
                ) : (
                  <GlowButton style={{ marginTop: 4 }} title={mode === 'login' ? 'Sign in' : resetSent ? 'Set new password' : 'Send code'} icon={mode === 'login' ? 'arrow-forward' : 'mail-outline'} onPress={submit} loading={busy} />
                )}

                {mode === 'login' ? <Pressable onPress={() => { setMode('forgot'); setResetSent(false); setErr(''); }} style={st.link}><Text style={st.linkT}>Forgot password?</Text></Pressable> : null}
                {mode === 'forgot' ? <Pressable onPress={() => go('login')} style={st.link}><Text style={st.linkT}>Back to sign in</Text></Pressable> : null}
                {mode === 'register' ? (
                  <Text style={st.legal}>
                    You must be 18 or older. By joining you agree to our{' '}
                    <Text style={st.legalA} accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/terms`)}>Terms</Text> and{' '}
                    <Text style={st.legalA} accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/privacy`)}>Privacy Policy</Text>.
                  </Text>
                ) : null}
              </Animated.View>
            </View>

            <View style={st.trust}>
              {[['shield-checkmark-outline', 'Verified profiles'], ['lock-closed-outline', 'Private by default'], ['heart-outline', 'Free to match']].map(([ic, l]) => (
                <View key={l} style={st.trustItem}><Ionicons name={ic} size={15} color="#FF9AB6" /><Text style={st.trustT}>{l}</Text></View>
              ))}
            </View>
            <Text style={st.credit}>Photos posed by models</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const shadow = (color, y, r, o) => (Platform.OS === 'web' ? { boxShadow: `0 ${y}px ${r}px ${color}` } : { shadowColor: color, shadowOffset: { width: 0, height: y }, shadowRadius: r / 2, shadowOpacity: o, elevation: 8 });
const st = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 99, backgroundColor: 'rgba(20,3,11,0.55)', borderWidth: 1, borderColor: K.line },
  home: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)', marginRight: 2 },
  homeOn: { backgroundColor: 'rgba(255,61,116,0.35)', borderColor: 'rgba(255,154,182,0.5)' },
  word: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 22, letterSpacing: -0.6 },
  up: { backgroundColor: K.spark, borderRadius: 9, borderBottomLeftRadius: 3, paddingHorizontal: 7, paddingVertical: 2, marginLeft: -4, marginTop: -12, transform: [{ rotate: '-6deg' }] },
  upT: { color: K.sparkInk, fontFamily: fonts.bold, fontSize: 14 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: K.spark, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99, ...shadow('rgba(0,0,0,0.45)', 10, 24, 0.4) },
  chipT: { color: K.sparkInk, fontFamily: fonts.bold, fontSize: 13 },
  body: { marginTop: -96, paddingHorizontal: 20, width: '100%', maxWidth: 480, alignSelf: 'center' },
  h1: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 44, lineHeight: 46, letterSpacing: -1.8 },
  lead: { color: K.mute, fontFamily: fonts.body, fontSize: 16, lineHeight: 23, marginTop: 12, marginBottom: 22 },
  card: { borderRadius: 30, padding: 18, backgroundColor: 'rgba(42,8,22,0.82)', borderWidth: 1, borderColor: K.line, ...shadow('rgba(0,0,0,0.5)', 30, 60, 0.5) },
  seg: { flexDirection: 'row', padding: 4, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: K.line, marginBottom: 20 },
  segPill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 99, ...shadow('rgba(255,61,116,0.55)', 8, 20, 0.5) },
  segBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11 },
  stepTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  stepN: { color: K.spark, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
  stepName: { color: '#fff', fontFamily: fonts.display, fontSize: 16 },
  bars: { flexDirection: 'row', gap: 6, marginBottom: 20 },
  bar: { flex: 1, height: 4, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)' },
  label: { color: 'rgba(255,255,255,0.78)', fontFamily: fonts.bold, fontSize: 13, marginBottom: 7 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: K.line, backgroundColor: K.field },
  fieldOn: { borderColor: '#FF4D80', backgroundColor: 'rgba(255,61,116,0.08)', ...shadow('rgba(255,61,116,0.35)', 0, 22, 0.4) },
  input: { flex: 1, color: '#fff', fontFamily: fonts.body, fontSize: 16, paddingVertical: 14 },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: -4, marginBottom: 14 },
  meter: { flex: 1, flexDirection: 'row', gap: 5 },
  meterBar: { flex: 1, height: 5, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.12)' },
  meterT: { color: K.mute, fontFamily: fonts.bold, fontSize: 12, minWidth: 62, textAlign: 'right' },
  age: { backgroundColor: K.spark, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3 },
  ageT: { color: K.sparkInk, fontFamily: fonts.bold, fontSize: 13 },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, alignItems: 'center', paddingVertical: 16, borderRadius: 18, borderWidth: 1, borderColor: K.line, backgroundColor: K.field, overflow: 'hidden' },
  choiceOn: { borderColor: 'transparent', ...shadow('rgba(255,61,116,0.5)', 12, 26, 0.5) },
  tick: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  hint: { color: 'rgba(255,255,255,0.5)', fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 10, marginBottom: 14 },
  welcome: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 26, letterSpacing: -0.8, marginBottom: 4 },
  err: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: 'rgba(255,107,125,0.12)', borderWidth: 1, borderColor: 'rgba(255,107,125,0.35)', marginBottom: 14 },
  errT: { color: '#FFD0D6', fontFamily: fonts.medium, fontSize: 14, flex: 1 },
  btn: { minHeight: 58, borderRadius: 99, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 22 },
  btnIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  glow: shadow('rgba(255,61,116,0.6)', 16, 36, 0.6),
  back: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: K.line, backgroundColor: K.field },
  link: { alignSelf: 'center', paddingVertical: 12, marginTop: 4 },
  linkT: { color: '#FF9AB6', fontFamily: fonts.bold, fontSize: 14 },
  legal: { color: 'rgba(255,255,255,0.5)', fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 14 },
  legalA: { color: '#FF9AB6', fontFamily: fonts.bold },
  trust: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 22 },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: K.line },
  trustT: { color: 'rgba(255,255,255,0.75)', fontFamily: fonts.medium, fontSize: 12.5 },
  credit: { color: 'rgba(255,255,255,0.32)', fontFamily: fonts.body, fontSize: 11, textAlign: 'center', marginTop: 14 },
});
