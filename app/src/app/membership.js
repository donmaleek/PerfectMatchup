// Membership: your plan, upgrading with M-Pesa or card (Paystack), renewals and receipts.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, SITE_URL } from '../lib/api';
import { useSession } from '../lib/session';
import { fonts } from '../lib/theme';
import { defaultCurrency, money, startCheckout, waitForPayment } from '../lib/billing';
import { GRAD, MARK, Squeeze, native, shadow } from '../components/fancy';
import { GOLD, INK, PlanBadge } from '../components/Upgrade';
import { IconButton, Screen, toast } from '../components/ui';

const MUTE = 'rgba(255,255,255,0.66)';
const day = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

export function perksOf(p) {
  const list = [];
  list.push(p.likesPerDay ? `${p.likesPerDay} likes a day` : 'Unlimited likes');
  list.push(p.revealsPerDay ? `See ${p.revealsPerDay} person who likes you each day` : 'See everyone who likes you');
  list.push(`${p.sparksPerDay} Spark${p.sparksPerDay > 1 ? 's' : ''} a day`);
  if (p.rewind) list.push('Rewind any swipe from the last hour');
  if (p.incognito) list.push('Incognito: only people you like see you');
  if (p.boostsPerMonth) list.push(`${p.boostsPerMonth} Boost${p.boostsPerMonth > 1 ? 's' : ''} a month`);
  if (p.matchmaker) list.unshift(`A personal matchmaker and ${p.introsPerWeek} hand-picked introductions a week`);
  if (p.discretion) list.splice(1, 0, 'Invisible mode, photos blurred until you match, quiet notifications, verified members only');
  return list;
}

function Perk({ text, gold }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginTop: 9 }}>
      <Ionicons name="checkmark-circle" size={18} color={gold ? '#FFC83D' : '#FF9AB6'} style={{ marginTop: 1 }} />
      <Text style={{ color: '#fff', fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, flex: 1 }}>{text}</Text>
    </View>
  );
}

function Cta({ title, onPress, gold, ghost, disabled, loading }) {
  if (ghost || disabled) {
    return (
      <Squeeze onPress={onPress} disabled={disabled} label={title} scaleTo={0.97} style={[st.ghost, gold && { borderColor: 'rgba(255,200,61,0.5)' }]}>
        <Text style={{ color: gold ? '#FFC83D' : '#fff', fontFamily: fonts.bold, fontSize: 15 }}>{title}</Text>
      </Squeeze>
    );
  }
  return (
    <Squeeze onPress={onPress} disabled={loading} label={title} scaleTo={0.97} style={[{ borderRadius: 99, marginTop: 18 }, shadow(gold ? 'rgba(255,200,61,0.35)' : 'rgba(255,61,116,0.5)', 10, 28)]}>
      <LinearGradient colors={gold ? GOLD : GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 52, borderRadius: 99, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        {loading ? <ActivityIndicator color={gold ? '#2A1A00' : '#fff'} /> : <Text style={{ color: gold ? '#2A1A00' : '#fff', fontFamily: fonts.bold, fontSize: 16 }}>{title}</Text>}
      </LinearGradient>
    </Squeeze>
  );
}

function Welcome({ plan, onClose }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, friction: 6, tension: 60, useNativeDriver: native }).start(); }, [v]);
  if (!plan) return null;
  const ops = plan === 'blackops';
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(8,1,4,0.86)', alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <Animated.View style={{ alignItems: 'center', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
          <Image source={MARK} style={{ width: 120, height: 120 }} />
          <View style={{ marginTop: 10 }}><PlanBadge plan={plan} /></View>
          <Text style={{ color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 34, letterSpacing: -1, textAlign: 'center', marginTop: 14 }}>
            Welcome to{'\n'}<Text style={{ color: ops ? '#FFC83D' : '#FF9AB6' }}>{ops ? 'Black Ops.' : 'Plus.'}</Text>
          </Text>
          <Text style={{ color: MUTE, fontFamily: fonts.body, fontSize: 15, textAlign: 'center', marginTop: 10, maxWidth: 320, lineHeight: 21 }}>
            {ops ? 'Your matchmaker will call you within 48 hours. Your discretion settings are ready.' : 'Unlimited likes, everyone who likes you, rewinds and incognito are on.'}
          </Text>
          <View style={{ width: 260 }}><Cta title={ops ? 'Set up my discretion' : 'Start swiping'} gold={ops} onPress={onClose} /></View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default function Membership() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { setMe } = useSession();
  const [data, setData] = useState(null);
  const [currency, setCurrency] = useState(defaultCurrency());
  const [busy, setBusy] = useState(null);
  const [checking, setChecking] = useState(false);
  const [welcome, setWelcome] = useState(null);
  const scroller = useRef(null);
  const [opsY, setOpsY] = useState(0);

  const load = useCallback(async () => {
    try {
      const d = await api('/billing');
      setData(d);
      setMe(d.me);
      if (d.me.membership.currency) setCurrency(d.me.membership.currency);
    } catch (e) { toast(e.message); }
  }, [setMe]);
  useEffect(() => { load(); }, [load]);

  const check = useCallback(async (ref) => {
    setChecking(true);
    try {
      const r = await waitForPayment(ref);
      setMe(r.me);
      if (r.payment.status === 'success') setWelcome(r.payment.plan);
      else if (r.payment.status === 'failed') toast('The payment did not go through. Nothing was charged.');
      else toast('Still confirming your payment. It will show here shortly.');
      await load();
    } catch (e) { toast(e.message); }
    setChecking(false);
  }, [load, setMe]);

  // Back from Paystack on the web: /membership?ref=...
  useEffect(() => {
    if (typeof params.ref === 'string' && params.ref) { check(params.ref); router.setParams({ ref: undefined }); }
  }, [params.ref, check, router]);

  useEffect(() => {
    if (params.plan === 'blackops' && opsY && scroller.current) scroller.current.scrollTo({ y: opsY - 20, animated: true });
  }, [params.plan, opsY]);

  const buy = async (plan) => {
    setBusy(plan);
    try { await startCheckout(plan, currency, check); } catch (e) { toast(e.message); }
    setBusy(null);
  };
  const autoRenew = async (on) => {
    try { setMe(await api('/billing/auto-renew', { method: 'POST', body: { on } })); load(); } catch (e) { toast(e.message); }
  };

  const header = (
    <View style={st.head}>
      <IconButton icon="chevron-back" label="Back" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
      <Text style={st.headT}>Membership</Text>
      <View style={{ width: 48 }} />
    </View>
  );
  if (!data) return <Screen style={{ backgroundColor: '#14030B' }}>{header}<ActivityIndicator color="#FF4D80" style={{ marginTop: 60 }} /></Screen>;

  const m = data.me.membership;
  const plans = Object.fromEntries(data.plans.map((p) => [p.id, p]));
  const app = data.application;
  const price = (id) => money(plans[id].prices[currency], currency);

  let opsCta;
  if (m.plan === 'blackops') opsCta = <><Cta title={`Add 30 days · ${price('blackops')}`} gold loading={busy === 'blackops'} onPress={() => buy('blackops')} /><Cta title="Manage Black Ops" gold ghost onPress={() => router.push('/black-ops')} /></>;
  else if (app?.status === 'approved') opsCta = <Cta title={`Start Black Ops · ${price('blackops')}`} gold loading={busy === 'blackops'} onPress={() => buy('blackops')} />;
  else if (app?.status === 'pending') opsCta = <Cta title="Application in review" gold ghost onPress={() => router.push('/black-ops')} />;
  else opsCta = <Cta title="Apply for Black Ops" gold onPress={() => router.push('/black-ops')} />;

  return (
    <Screen style={{ backgroundColor: '#14030B' }}>
      <LinearGradient colors={['#3A0718', '#14030B']} style={StyleSheet.absoluteFill} />
      {header}
      <ScrollView ref={scroller} contentContainerStyle={{ padding: 18, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        {checking ? (
          <View style={st.notice}><ActivityIndicator color="#FFC83D" /><Text style={st.noticeT}>Confirming your payment…</Text></View>
        ) : null}
        {data.testMode ? (
          <View style={[st.notice, { borderColor: 'rgba(255,200,61,0.4)' }]}>
            <Ionicons name="flask" size={16} color="#FFC83D" />
            <Text style={st.noticeT}>Test mode: checkout is simulated and no money moves. Add a Paystack key on the server to take real payments.</Text>
          </View>
        ) : null}

        {/* Where you are now */}
        {m.plan === 'free' ? (
          <View style={{ marginBottom: 18 }}>
            <Text style={st.h1}>Go further,{'\n'}<Text style={{ color: '#FFC83D' }}>your way.</Text></Text>
            <Text style={st.lead}>Everything you need to meet someone stays free. Plus gives you more reach. Black Ops gives you a matchmaker and total discretion.</Text>
          </View>
        ) : (
          <LinearGradient colors={m.plan === 'blackops' ? ['#2A1D06', INK] : ['#5A0E2C', '#2A0716']} style={[st.current, m.plan === 'blackops' && { borderColor: 'rgba(255,200,61,0.5)' }]}>
            <PlanBadge plan={m.plan} />
            <Text style={[st.h1, { fontSize: 28, marginTop: 10 }]}>You are on {m.name}.</Text>
            <Text style={st.lead}>Active until <Text style={{ color: '#fff', fontFamily: fonts.bold }}>{day(m.until)}</Text>.</Text>
            {data.canAutoRenew ? (
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <Text style={st.rowT}>Renew automatically</Text>
                  <Text style={st.rowS}>{m.autoRenew ? 'Your card is charged on the last day. Switch off any time.' : 'Off. Your membership ends on that date.'}</Text>
                </View>
                <Switch value={m.autoRenew} onValueChange={autoRenew} trackColor={{ true: m.plan === 'blackops' ? '#C8961E' : '#D81B4F' }} accessibilityLabel="Renew automatically" />
              </View>
            ) : (
              <Text style={[st.rowS, { marginTop: 12 }]}>Paid with M-Pesa, so it does not renew by itself. We will remind you 3 days before it ends.</Text>
            )}
          </LinearGradient>
        )}

        {/* Currency */}
        <View style={st.seg}>
          {[['KES', 'KES', 'M-Pesa or card'], ['USD', 'USD', 'Card']].map(([k, l, s]) => (
            <Pressable key={k} onPress={() => setCurrency(k)} accessibilityRole="button" accessibilityState={{ selected: currency === k }} style={[st.segB, currency === k && st.segOn]}>
              <Text style={[st.segT, currency === k && { color: '#14030B' }]}>{l}</Text>
              <Text style={[st.segS, currency === k && { color: 'rgba(20,3,11,0.7)' }]}>{s}</Text>
            </Pressable>
          ))}
        </View>

        {/* Plus */}
        <View style={[st.card, params.plan === 'plus' && { borderColor: 'rgba(255,77,128,0.7)' }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <PlanBadge plan="plus" />
            {m.plan === 'plus' ? <Text style={st.tag}>Your plan</Text> : null}
          </View>
          <Text style={st.price}>{price('plus')}<Text style={st.per}> / 30 days</Text></Text>
          <Text style={st.rowS}>More reach, more control.</Text>
          {perksOf(plans.plus).map((t) => <Perk key={t} text={t} />)}
          {m.plan === 'blackops'
            ? <Cta title="Included in Black Ops" disabled />
            : <Cta title={m.plan === 'plus' ? `Add 30 days · ${price('plus')}` : `Get Plus · ${price('plus')}`} loading={busy === 'plus'} onPress={() => buy('plus')} />}
        </View>

        {/* Black Ops */}
        <View onLayout={(e) => setOpsY(e.nativeEvent.layout.y)}>
          <LinearGradient colors={['#241806', INK, INK]} style={[st.card, st.ops, params.plan === 'blackops' && { borderColor: '#FFC83D' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <PlanBadge plan="blackops" />
              {m.plan === 'blackops' ? <Text style={[st.tag, { color: '#FFC83D' }]}>Your plan</Text> : <Text style={[st.tag, { color: 'rgba(255,200,61,0.8)' }]}>By application</Text>}
            </View>
            <Text style={[st.price, { color: '#FFE08A' }]}>{price('blackops')}<Text style={st.per}> / 30 days</Text></Text>
            <Text style={st.rowS}>Discreet, assisted dating. A matchmaker finds them; nobody finds you.</Text>
            {perksOf(plans.blackops).map((t) => <Perk key={t} text={t} gold />)}
            {opsCta}
          </LinearGradient>
        </View>

        {/* Free */}
        <View style={[st.card, { backgroundColor: 'rgba(255,255,255,0.03)' }]}>
          <Text style={[st.rowT, { fontSize: 16 }]}>Free, always</Text>
          <Text style={st.rowS}>Swiping, matching, chat, compatibility, date plans and every safety tool. {perksOf(plans.free).slice(0, 3).map((x) => x.charAt(0).toLowerCase() + x.slice(1)).join(', ')}.</Text>
        </View>

        {data.payments.length ? (
          <>
            <Text style={st.h2}>Receipts</Text>
            {data.payments.map((p) => (
              <View key={p.reference} style={st.receipt}>
                <Ionicons name={p.status === 'success' ? (p.channel === 'card' ? 'card' : 'phone-portrait') : 'close-circle'} size={18} color={p.status === 'success' ? '#FFC83D' : '#FF5A6E'} />
                <View style={{ flex: 1 }}>
                  <Text style={st.rowT}>{p.planName}{p.renewal ? ' renewal' : ''} · {money(p.amount, p.currency)}</Text>
                  <Text style={st.rowS}>{day(p.at)} · {p.status === 'success' ? (p.channel === 'card' ? 'Card' : 'M-Pesa') : 'Not completed'}</Text>
                </View>
              </View>
            ))}
          </>
        ) : null}

        <Text style={st.fine}>
          Memberships last 30 days. Card payments renew automatically unless you switch it off; M-Pesa payments do not, and we remind you before they end. Payments are processed securely by Paystack; we never see your card or M-Pesa PIN.{' '}
          <Text style={{ color: '#FF9AB6' }} onPress={() => Linking.openURL(`${SITE_URL}/terms`)}>Terms</Text>{' · '}
          <Text style={{ color: '#FF9AB6' }} onPress={() => Linking.openURL(`${SITE_URL}/pricing`)}>Compare plans</Text>
        </Text>
      </ScrollView>
      <Welcome plan={welcome} onClose={() => { const p = welcome; setWelcome(null); router.replace(p === 'blackops' ? '/black-ops' : '/'); }} />
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6 },
  headT: { color: '#fff', fontFamily: fonts.display, fontSize: 18 },
  h1: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 36, letterSpacing: -1.2, lineHeight: 40 },
  h2: { color: '#fff', fontFamily: fonts.display, fontSize: 19, marginTop: 26, marginBottom: 6 },
  lead: { color: MUTE, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: 8 },
  current: { borderRadius: 26, padding: 20, borderWidth: 1, borderColor: 'rgba(255,77,128,0.4)', marginBottom: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  rowT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  rowS: { color: MUTE, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, marginTop: 3 },
  seg: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 18, padding: 4, marginBottom: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  segB: { flex: 1, borderRadius: 14, paddingVertical: 9, alignItems: 'center' },
  segOn: { backgroundColor: '#FFE08A' },
  segT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  segS: { color: MUTE, fontFamily: fonts.body, fontSize: 12 },
  card: { borderRadius: 26, padding: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(255,255,255,0.05)', marginBottom: 14 },
  ops: { borderColor: 'rgba(255,200,61,0.45)' },
  tag: { color: MUTE, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase' },
  price: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 32, letterSpacing: -1, marginTop: 14 },
  per: { color: MUTE, fontFamily: fonts.body, fontSize: 15, letterSpacing: 0 },
  ghost: { minHeight: 50, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16, padding: 12, marginBottom: 14 },
  noticeT: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.body, fontSize: 13, lineHeight: 18, flex: 1 },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  fine: { color: 'rgba(255,255,255,0.5)', fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, marginTop: 22, textAlign: 'center' },
});
