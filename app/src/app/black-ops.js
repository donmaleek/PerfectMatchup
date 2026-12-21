// Black Ops: discreet, matchmaker-assisted dating. Apply, get approved, then pay; members manage discretion here.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { useEvents, useSession } from '../lib/session';
import { fonts } from '../lib/theme';
import { defaultCurrency, money, startCheckout, waitForPayment } from '../lib/billing';
import { Squeeze, shadow } from '../components/fancy';
import { GOLD, INK, PlanBadge } from '../components/Upgrade';
import { IconButton, Screen, toast } from '../components/ui';

const G = '#FFC83D';
const MUTE = 'rgba(255,255,255,0.64)';

const PILLARS = [
  ['eye-off', 'Invisible', 'Nobody sees you in Discover, Picks or Likes until you like them first.'],
  ['color-filter', 'Blurred until matched', 'Your photos stay softly blurred to anyone you have not matched with.'],
  ['notifications-off', 'Quiet phone', 'Notifications never show a name, a photo, or that it is a dating app.'],
  ['shield-checkmark', 'Verified only', 'You only see, and are seen by, members who verified with a selfie.'],
  ['person', 'Your matchmaker', 'A real person learns what you want on a call, then does the searching.'],
  ['people', 'Three introductions a week', 'Hand-picked, with a note on why. Both of you say yes before either sees the other.'],
];
const STEPS = [['Apply', 'Five questions, two minutes.'], ['The call', 'Your matchmaker calls within 48 hours.'], ['Membership', 'Once approved, start for 30 days.'], ['Introductions', 'Say yes, and you are matched.']];

function GoldButton({ title, onPress, loading, ghost, icon }) {
  if (ghost) {
    return (
      <Squeeze onPress={onPress} label={title} scaleTo={0.97} style={st.ghost}>
        {icon ? <Ionicons name={icon} size={17} color={G} /> : null}
        <Text style={{ color: G, fontFamily: fonts.bold, fontSize: 15 }}>{title}</Text>
      </Squeeze>
    );
  }
  return (
    <Squeeze onPress={onPress} disabled={loading} label={title} scaleTo={0.97} style={[{ borderRadius: 99, marginTop: 16 }, shadow('rgba(255,200,61,0.35)', 10, 30)]}>
      <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 54, borderRadius: 99, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
        {loading ? <ActivityIndicator color="#2A1A00" /> : <><Text style={{ color: '#2A1A00', fontFamily: fonts.bold, fontSize: 16 }}>{title}</Text><Ionicons name="arrow-forward" size={18} color="#2A1A00" /></>}
      </LinearGradient>
    </Squeeze>
  );
}

function Input({ label, hint, ...p }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput placeholderTextColor="rgba(255,255,255,0.35)" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} {...p}
        style={[st.input, p.multiline && { minHeight: 92, textAlignVertical: 'top', paddingTop: 12 }, focus && { borderColor: G }]} />
      {hint ? <Text style={st.hint}>{hint}</Text> : null}
    </View>
  );
}

function Toggle({ icon, title, sub, value, onChange }) {
  return (
    <View style={st.toggle}>
      <View style={st.tIcon}><Ionicons name={icon} size={18} color={G} /></View>
      <View style={{ flex: 1 }}>
        <Text style={st.tT}>{title}</Text>
        <Text style={st.tS}>{sub}</Text>
      </View>
      <Switch value={!!value} onValueChange={onChange} trackColor={{ true: '#C8961E' }} thumbColor={value ? '#FFE08A' : undefined} accessibilityLabel={title} />
    </View>
  );
}

export default function BlackOps() {
  const router = useRouter();
  const { me, setMe } = useSession();
  const [data, setData] = useState(null);
  const [intros, setIntros] = useState([]);
  const [f, setF] = useState({ about: '', lookingFor: '', discretion: '', contact: '', callTime: '' });
  const [sending, setSending] = useState(false);
  const [paying, setPaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  const load = useCallback(async () => {
    try {
      const [d, i] = await Promise.all([api('/billing'), api('/intros')]);
      setData(d);
      setMe(d.me);
      setIntros(i);
    } catch (e) { toast(e.message); }
  }, [setMe]);
  useEffect(() => { load(); }, [load]);
  useEvents((e) => { if (e === 'blackops' || e === 'intro' || e === 'membership') load(); });

  const apply = async () => {
    setSending(true);
    try {
      await api('/blackops/apply', { method: 'POST', body: f });
      setEditing(false);
      await load();
      toast('Application sent. Your matchmaker will call you.');
    } catch (e) { toast(e.message); }
    setSending(false);
  };
  const pay = async () => {
    setPaying(true);
    const currency = data.me.membership.currency || defaultCurrency();
    try {
      await startCheckout('blackops', currency, async (ref) => { const r = await waitForPayment(ref); setMe(r.me); load(); });
    } catch (e) { toast(e.message); }
    setPaying(false);
  };
  const patch = async (body) => {
    try { setMe(await api('/me', { method: 'PATCH', body })); } catch (e) { toast(e.message); }
  };

  const header = (
    <View style={st.head}>
      <IconButton icon="chevron-back" label="Back" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.replace('/membership'))} />
      <PlanBadge plan="blackops" />
      <View style={{ width: 48 }} />
    </View>
  );
  if (!data) return <Screen style={{ backgroundColor: INK }}>{header}<ActivityIndicator color={G} style={{ marginTop: 60 }} /></Screen>;

  const member = data.me.membership.plan === 'blackops';
  const app = data.application;
  const price = data.plans.find((p) => p.id === 'blackops').prices;
  const cur = data.me.membership.currency || defaultCurrency();
  const open = intros.filter((i) => i.status === 'pending');
  const showForm = !member && (!app || app.status === 'declined' || editing);

  return (
    <Screen style={{ backgroundColor: INK }}>
      <LinearGradient colors={['#2B1C05', INK, INK]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, maxWidth: 640, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <Text style={st.h1}>Discreet.{'\n'}Assisted.{'\n'}<Text style={{ color: G }}>Yours.</Text></Text>
          <Text style={st.lead}>
            {member ? `Welcome back, ${me.name}. Your matchmaker is on it.` : 'For people who cannot be seen on a dating app, and people too busy to swipe. A matchmaker finds them. Nobody finds you.'}
          </Text>
          {!member ? <Text style={st.price}>{money(price[cur], cur)}<Text style={st.per}> / 30 days · by application</Text></Text> : null}

          {member ? (
            <>
              <View style={[st.panel, { marginTop: 22 }]}>
                <Text style={st.eyebrow}>Your introductions</Text>
                <Text style={st.big}>{open.length ? `${open.length} waiting for you` : 'The next one is on its way'}</Text>
                <Text style={st.tS}>Three hand-picked people a week. Both of you say yes before either sees the other.</Text>
                <GoldButton title={open.length ? 'See introductions' : 'View past introductions'} onPress={() => router.push('/intros')} />
              </View>

              <Text style={st.h2}>Discretion</Text>
              <Toggle icon="eye-off" title="Invisible" sub="Only people you like can see you." value={me.incognito} onChange={(v) => patch({ incognito: v })} />
              <Toggle icon="color-filter" title="Blur my photos until we match" sub="Everyone else sees a soft blur." value={me.blurPhotos} onChange={(v) => patch({ blurPhotos: v })} />
              <Toggle icon="notifications-off" title="Quiet notifications" sub={'Lock screen shows only "You have a new update."'} value={me.quietPush} onChange={(v) => patch({ quietPush: v })} />
              <Toggle icon="shield-checkmark" title="Verified members only" sub={me.verified === 'verified' ? 'See and be seen only by verified people.' : 'Verify yourself too, from your Profile, to be seen by them.'} value={me.verifiedOnly} onChange={(v) => patch({ verifiedOnly: v })} />

              <View style={[st.panel, { marginTop: 18 }]}>
                <Text style={st.eyebrow}>Membership</Text>
                <Text style={st.tT}>Active until {new Date(data.me.membership.until).toDateString()}</Text>
                <GoldButton ghost icon="card" title="Renew or see receipts" onPress={() => router.push('/membership?plan=blackops')} />
              </View>
            </>
          ) : null}

          {!member && app && !showForm ? (
            <View style={[st.panel, { marginTop: 22 }]}>
              <Text style={st.eyebrow}>Your application</Text>
              {app.status === 'pending' ? (
                <>
                  <Text style={st.big}>In review</Text>
                  <Text style={st.tS}>Sent {new Date(app.createdAt).toDateString()}. Your matchmaker will call the number you gave within 48 hours. Nothing about this appears on your profile.</Text>
                  <GoldButton ghost icon="create" title="Edit my answers" onPress={() => { setF({ ...f, ...app.answers }); setEditing(true); }} />
                </>
              ) : (
                <>
                  <Text style={st.big}>You are approved</Text>
                  {app.note ? <Text style={st.note}>“{app.note}”</Text> : null}
                  <Text style={st.tS}>Start your membership and your matchmaker begins this week.</Text>
                  <GoldButton title={`Start Black Ops · ${money(price[cur], cur)}`} loading={paying} onPress={pay} />
                  <Text style={[st.hint, { textAlign: 'center' }]}>M-Pesa or card. Change currency on the Membership screen.</Text>
                </>
              )}
            </View>
          ) : null}

          {!member ? (
            <>
              <Text style={st.h2}>What you get</Text>
              <View style={st.grid}>
                {PILLARS.map(([icon, t, s]) => (
                  <View key={t} style={st.pillar}>
                    <Ionicons name={icon} size={20} color={G} />
                    <Text style={st.pT}>{t}</Text>
                    <Text style={st.pS}>{s}</Text>
                  </View>
                ))}
              </View>
              <Text style={st.h2}>How it works</Text>
              {STEPS.map(([t, s], i) => (
                <View key={t} style={st.step}>
                  <Text style={st.stepN}>{i + 1}</Text>
                  <View style={{ flex: 1 }}><Text style={st.tT}>{t}</Text><Text style={st.tS}>{s}</Text></View>
                </View>
              ))}
            </>
          ) : null}

          {showForm ? (
            <View style={[st.panel, { marginTop: 24 }]}>
              <Text style={st.eyebrow}>{app?.status === 'declined' ? 'Apply again' : 'Apply'}</Text>
              {app?.status === 'declined' && app.note ? <Text style={st.note}>“{app.note}”</Text> : null}
              <Text style={[st.tS, { marginBottom: 16 }]}>Only your matchmaker reads this. It never appears on your profile.</Text>
              <Input label="A little about you" value={f.about} onChangeText={set('about')} multiline maxLength={800} placeholder="Work, life, what a good week looks like" />
              <Input label="Who you hope to meet" value={f.lookingFor} onChangeText={set('lookingFor')} multiline maxLength={800} placeholder="The person, not a checklist" />
              <Input label="What discretion means for you (optional)" value={f.discretion} onChangeText={set('discretion')} maxLength={500} placeholder="For example: I am a public figure" />
              <Input label="Phone or WhatsApp for your call" value={f.contact} onChangeText={set('contact')} maxLength={60} keyboardType="phone-pad" placeholder="+254 7xx xxx xxx" hint="Used only by your matchmaker." />
              <Input label="Best time to call (optional)" value={f.callTime} onChangeText={set('callTime')} maxLength={80} placeholder="Weekday evenings" />
              <GoldButton title="Send my application" loading={sending} onPress={apply} />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6 },
  h1: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 44, letterSpacing: -1.6, lineHeight: 46, marginTop: 6 },
  h2: { color: '#fff', fontFamily: fonts.display, fontSize: 20, marginTop: 28, marginBottom: 12 },
  lead: { color: MUTE, fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23, marginTop: 12 },
  price: { color: '#FFE08A', fontFamily: fonts.displayHeavy, fontSize: 26, marginTop: 16 },
  per: { color: MUTE, fontFamily: fonts.body, fontSize: 14 },
  panel: { borderRadius: 24, padding: 18, borderWidth: 1, borderColor: 'rgba(255,200,61,0.35)', backgroundColor: 'rgba(255,200,61,0.05)' },
  eyebrow: { color: G, fontFamily: fonts.bold, fontSize: 12, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 8 },
  big: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 24, letterSpacing: -0.6, marginBottom: 6 },
  note: { color: '#FFE08A', fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, fontStyle: 'italic', marginVertical: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pillar: { flexGrow: 1, flexBasis: 160, borderRadius: 20, padding: 14, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  pT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15, marginTop: 10 },
  pS: { color: MUTE, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 4 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)' },
  stepN: { width: 34, height: 34, borderRadius: 17, textAlign: 'center', lineHeight: 34, color: INK, backgroundColor: G, fontFamily: fonts.displayHeavy, fontSize: 15, overflow: 'hidden' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)' },
  tIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,200,61,0.1)' },
  tT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  tS: { color: MUTE, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, marginTop: 2 },
  label: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.bold, fontSize: 13, marginBottom: 6 },
  input: { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', backgroundColor: 'rgba(255,255,255,0.05)', color: '#fff', paddingHorizontal: 14, fontFamily: fonts.body, fontSize: 15 },
  hint: { color: 'rgba(255,255,255,0.45)', fontFamily: fonts.body, fontSize: 12, marginTop: 6 },
  ghost: { minHeight: 48, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,200,61,0.5)', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, marginTop: 14 },
});
