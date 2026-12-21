import { useCallback, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api, upload, SITE_URL } from '../../lib/api';
import { useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Ambient, GradientButton, RingAvatar, Squeeze, TAB_SPACE } from '../../components/fancy';
import { Button, Chip, Confirm, H, IconButton, Row, Screen, T, Verified, toast } from '../../components/ui';
import { Ionicons } from '@expo/vector-icons';
import { GOLD, INK, PlanBadge } from '../../components/Upgrade';

const GENDERS = [['woman', 'Women'], ['man', 'Men'], ['nonbinary', 'Non-binary people']];

function Stepper({ label, value, onChange, min, max, step = 1, unit = '' }) {
  const c = useTheme();
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <T style={{ flex: 1 }}>{label}</T>
      <IconButton icon="remove" label={`Decrease ${label}`} size={40} bg={c.soft} onPress={() => onChange(Math.max(min, value - step))} disabled={value <= min} />
      <T weight="800" style={{ minWidth: 64, textAlign: 'center' }}>{value}{unit}</T>
      <IconButton icon="add" label={`Increase ${label}`} size={40} bg={c.soft} onPress={() => onChange(Math.min(max, value + step))} disabled={value >= max} />
    </Row>
  );
}

function MembershipCard({ m, onPress }) {
  const plan = m?.plan || 'free';
  const ops = plan === 'blackops';
  const until = m?.until ? new Date(m.until).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null;
  const title = plan === 'free' ? 'Upgrade your dating' : ops ? 'Black Ops' : 'Perfect Matchup Plus';
  const sub = plan === 'free' ? 'Plus: unlimited likes and see who likes you. Black Ops: a matchmaker and total discretion.' : `${m.autoRenew ? 'Renews' : 'Active until'} ${until}. Tap to manage.`;
  return (
    <Squeeze onPress={onPress} label={title} scaleTo={0.98} style={{ marginTop: 18, borderRadius: 24 }}>
      <LinearGradient colors={ops ? ['#2B1C05', INK] : plan === 'plus' ? ['#6B1033', '#2A0716'] : ['#3A2606', '#2A0716']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: ops || plan === 'free' ? 'rgba(255,200,61,0.45)' : 'rgba(255,77,128,0.5)' }}>
        <LinearGradient colors={GOLD} style={{ width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={ops ? 'diamond' : plan === 'plus' ? 'add-circle' : 'sparkles'} size={22} color="#2A1A00" />
        </LinearGradient>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 17 }}>{title}</Text>
            {plan !== 'free' ? <PlanBadge plan={plan} small /> : null}
          </View>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontFamily: fonts.body, fontSize: 13, lineHeight: 18, marginTop: 3 }}>{sub}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={ops || plan === 'free' ? '#FFC83D' : '#FF9AB6'} />
      </LinearGradient>
    </Squeeze>
  );
}

export default function Profile() {
  const c = useTheme();
  const router = useRouter();
  const { me, setMe, signOut } = useSession();
  const [dated, setDated] = useState([]);
  const [confirm, setConfirm] = useState(null);
  const [verifying, setVerifying] = useState(false);

  useFocusEffect(useCallback(() => {
    api('/matches').then((l) => setDated(l.filter((m) => m.datePlanned && !m.feedbackGiven))).catch(() => {});
  }, []));

  const patch = async (body) => {
    setMe({ ...me, ...body });
    try { setMe(await api('/me', { method: 'PATCH', body })); } catch (e) { toast(e.message); }
  };

  const verify = async () => {
    try {
      let res;
      if (Platform.OS === 'web') {
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      } else {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return toast('Camera access is needed to take a verification selfie.');
        res = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.8 });
      }
      if (res.canceled) return;
      setVerifying(true);
      setMe(await upload('/me/verify', 'selfie', res.assets[0]));
      toast('Selfie received. We will review it shortly.');
    } catch (e) {
      toast(e.message);
    } finally {
      setVerifying(false);
    }
  };

  const feedback = async (m, rating) => {
    try {
      await api(`/matches/${m.id}/feedback`, { method: 'POST', body: { rating } });
      setDated((d) => d.filter((x) => x.id !== m.id));
      toast(rating === 1 ? 'Love that. We will look for more people like them.' : 'Thanks. This quietly tunes your picks.');
    } catch (e) { toast(e.message); }
  };

  const completion = [me.photos.length >= 2, me.prompts.length >= 2, me.bio.length > 20, me.answers.length >= 6, me.verified === 'verified'].filter(Boolean).length * 20;
  const verifyText = { none: 'Not verified yet', pending: 'Selfie under review', verified: 'Verified', rejected: 'Not approved. Try again with a clear selfie.' }[me.verified];

  const next = me.photos.length < 2 ? 'Add a second photo' : me.prompts.length < 2 ? 'Answer another prompt' : me.bio.length <= 20 ? 'Write a short bio' : me.answers.length < 6 ? 'Answer more Vibe questions' : me.verified !== 'verified' ? 'Get verified' : null;
  return (
    <Screen style={{ backgroundColor: 'transparent' }}>
      <Ambient photo={me.photos[0]?.url} opacity={0.5} />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: TAB_SPACE + 10, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <View style={{ alignItems: 'center', paddingTop: 10 }}>
          <RingAvatar uri={me.photos[0]?.url} size={128}>
            {me.verified === 'verified' ? <View style={{ position: 'absolute', bottom: 4, right: 6 }}><Verified size={28} /></View> : null}
          </RingAvatar>
          <Text style={pst.name}>{me.name}<Text style={{ fontFamily: fonts.body, color: 'rgba(255,255,255,0.75)' }}>, {me.age}</Text></Text>
          <Text style={pst.job}>{me.job || (me.mode === 'friends' ? 'Here to make friends' : 'Here to date')}</Text>
          <View style={pst.meter}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={pst.meterK}>Profile strength</Text>
              <Text style={pst.meterV}>{completion}%</Text>
            </View>
            <View style={pst.track}><LinearGradient colors={['#FFC83D', '#FF4D80']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(4, completion)}%`, height: '100%', borderRadius: 5 }} /></View>
            {next ? <Text style={pst.next}>Next: {next} for more matches</Text> : <Text style={pst.next}>Your profile is complete ✦</Text>}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' }}>
            <GradientButton title="Edit profile" icon="create" style={{ flex: 1 }} onPress={() => router.push('/edit-profile')} />
            <Squeeze label="Preview my profile" onPress={() => router.push(`/profile/${me.id}`)} style={pst.ghost}>
              <Ionicons name="eye-outline" size={18} color="#fff" /><Text style={pst.ghostT}>Preview</Text>
            </Squeeze>
          </View>
        </View>

        <MembershipCard m={me.membership} onPress={() => router.push(me.membership?.plan === 'blackops' ? '/black-ops' : '/membership')} />

        {dated.map((m) => (
          <View key={m.id} style={{ backgroundColor: c.soft, borderRadius: 16, padding: 14, marginTop: 14 }}>
            <T>How was your date with <T weight="800" color={c.brand}>{m.other.name}</T>? Only we see your answer.</T>
            <Row wrap style={{ marginTop: 10 }}>
              <Chip small label="Great, want another" onPress={() => feedback(m, 1)} />
              <Chip small label="It was okay" onPress={() => feedback(m, 2)} />
              <Chip small label="Not for me" onPress={() => feedback(m, 3)} />
            </Row>
          </View>
        ))}

        <H size={19} style={{ marginTop: 22 }}>Verification</H>
        <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
          <View style={{ flex: 1 }}><T>{verifyText}</T><T size={13} mute>A blue check shows matches you are who your photos say.</T></View>
          {me.verified === 'none' || me.verified === 'rejected' ? <Button title="Verify" icon="shield-checkmark" small loading={verifying} onPress={verify} /> : null}
        </Row>

        <H size={19} style={{ marginTop: 18 }}>Looking for</H>
        <Row style={{ backgroundColor: c.soft, borderRadius: 99, padding: 3, marginTop: 8 }} gap={0}>
          {[['date', 'Dating'], ['friends', 'Friends']].map(([k, l]) => <Chip key={k} label={l} selected={me.mode === k} onPress={() => patch({ mode: k })} style={{ flex: 1, alignItems: 'center', borderWidth: 0 }} />)}
        </Row>
        <T size={13} mute weight="700" style={{ marginTop: 14, marginBottom: 6 }}>Show me</T>
        <Row wrap>
          {GENDERS.map(([k, l]) => {
            const on = me.interestedIn.includes(k);
            return <Chip key={k} label={l} selected={on} onPress={() => (on && me.interestedIn.length === 1 ? toast('Choose at least one.') : patch({ interestedIn: on ? me.interestedIn.filter((x) => x !== k) : [...me.interestedIn, k] }))} />;
          })}
        </Row>
        <Stepper label="Maximum distance" value={me.maxDistanceKm} min={1} max={500} step={me.maxDistanceKm >= 50 ? 25 : 5} unit=" km" onChange={(v) => patch({ maxDistanceKm: v })} />
        <Stepper label="Youngest age" value={me.ageMin} min={18} max={me.ageMax} onChange={(v) => patch({ ageMin: v })} />
        <Stepper label="Oldest age" value={me.ageMax} min={me.ageMin} max={99} onChange={(v) => patch({ ageMax: v })} />

        <H size={19} style={{ marginTop: 22 }}>Privacy</H>
        <Row style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <View style={{ flex: 1 }}><Row gap={6}><T>Incognito</T>{me.membership?.plan === 'free' ? <PlanBadge plan="plus" small /> : null}</Row><T size={13} mute>Only people you like can see you.</T></View>
          <Switch value={me.incognito} onValueChange={(v) => patch({ incognito: v })} trackColor={{ true: c.brand }} accessibilityLabel="Incognito" />
        </Row>

        {me.isAdmin ? <Button title="Admin tools" icon="construct" variant="soft" style={{ marginTop: 18 }} onPress={() => router.push('/admin')} /> : null}
        <Button title="Sign out" variant="outline" style={{ marginTop: 22 }} onPress={() => setConfirm('signout')} />
        <Row wrap gap={4} style={{ justifyContent: 'center', marginTop: 16 }}>
          {[['Help & FAQ', 'faq'], ['Safety guide', 'safety'], ['Privacy policy', 'privacy'], ['Terms of use', 'terms']].map(([l, path]) => (
            <Button key={path} title={l} variant="outline" small style={{ borderWidth: 0 }} onPress={() => Linking.openURL(`${SITE_URL}/${path}`)} />
          ))}
        </Row>
        <Pressable onPress={() => setConfirm('delete')} accessibilityRole="button" style={{ padding: 14, alignItems: 'center' }}>
          <T color={c.danger} weight="700">Delete my account</T>
        </Pressable>
      </ScrollView>

      <Confirm visible={confirm === 'signout'} title="Sign out?" confirm="Sign out" onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); signOut(); }} />
      <Confirm
        visible={confirm === 'delete'}
        title="Delete your account?"
        body="Your profile, photos, matches and messages will be permanently deleted. This cannot be undone."
        confirm="Delete forever"
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          setConfirm(null);
          try { await api('/me', { method: 'DELETE' }); await signOut(); } catch (e) { toast(e.message); }
        }}
      />
    </Screen>
  );
}

const pst = StyleSheet.create({
  name: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 32, letterSpacing: -1, marginTop: 14 },
  job: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.medium, fontSize: 15, marginTop: 2 },
  meter: { width: '100%', marginTop: 18, padding: 16, borderRadius: 22, backgroundColor: 'rgba(20,3,11,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  meterK: { color: '#fff', fontFamily: fonts.bold, fontSize: 14 },
  meterV: { color: '#FFC83D', fontFamily: fonts.displayHeavy, fontSize: 20 },
  track: { height: 9, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 10, overflow: 'hidden' },
  next: { color: 'rgba(255,255,255,0.6)', fontFamily: fonts.body, fontSize: 13, marginTop: 8 },
  ghost: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, paddingHorizontal: 20, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', backgroundColor: 'rgba(255,255,255,0.06)' },
  ghostT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
});
