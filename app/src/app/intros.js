// Matchmaker introductions: double opt-in. You see a blurred photo and your matchmaker's note; both say yes to match.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { useEvents } from '../lib/session';
import { fonts } from '../lib/theme';
import { Squeeze, shadow } from '../components/fancy';
import { GOLD, INK } from '../components/Upgrade';
import { IconButton, Screen, Verified, toast } from '../components/ui';

const G = '#FFC83D';
const MUTE = 'rgba(255,255,255,0.64)';

function IntroCard({ intro, onAnswer, onOpen }) {
  const [busy, setBusy] = useState(null);
  const p = intro.person;
  const answer = async (yes) => { setBusy(yes ? 'yes' : 'no'); await onAnswer(intro.id, yes); setBusy(null); };
  const matched = intro.status === 'matched';
  return (
    <View style={[st.card, matched && { borderColor: G }]}>
      <View style={st.photoWrap}>
        {p.photo ? <Image source={{ uri: p.photo }} style={StyleSheet.absoluteFill} resizeMode="cover" blurRadius={matched ? 0 : 6} /> : null}
        <LinearGradient colors={['transparent', 'rgba(11,5,7,0.92)']} style={StyleSheet.absoluteFill} />
        {!matched ? (
          <View style={st.lock}><Ionicons name="lock-closed" size={14} color={G} /><Text style={st.lockT}>Revealed when you both say yes</Text></View>
        ) : null}
        <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={st.name}>{p.name}, {p.age}</Text>
            {p.verified ? <Verified size={20} /> : null}
          </View>
          <Text style={st.sub}>{[p.job, p.compat != null ? `${p.compat}% compatible` : null].filter(Boolean).join(' · ')}</Text>
        </View>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={st.eyebrow}>From your matchmaker</Text>
        <Text style={st.note}>“{intro.note}”</Text>
        {matched ? (
          <Squeeze onPress={() => onOpen(intro)} label="Start talking" scaleTo={0.97} style={[{ borderRadius: 99, marginTop: 14 }, shadow('rgba(255,200,61,0.3)', 8, 24)]}>
            <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.btn}>
              <Ionicons name="chatbubbles" size={18} color="#2A1A00" /><Text style={st.btnT}>You both said yes. Start talking</Text>
            </LinearGradient>
          </Squeeze>
        ) : intro.waitingOnThem ? (
          <View style={st.waiting}><Ionicons name="hourglass" size={16} color={G} /><Text style={st.waitT}>You said yes. Waiting for {p.name}. They will not know unless they say yes too.</Text></View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Squeeze onPress={() => answer(false)} disabled={!!busy} label="Not for me" scaleTo={0.97} box={{ flex: 1 }} style={st.no}>
              {busy === 'no' ? <ActivityIndicator color="#fff" /> : <Text style={st.noT}>Not for me</Text>}
            </Squeeze>
            <Squeeze onPress={() => answer(true)} disabled={!!busy} label="Yes, introduce us" scaleTo={0.97} box={{ flex: 1.4 }} style={{ borderRadius: 99 }}>
              <LinearGradient colors={GOLD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.btn}>
                {busy === 'yes' ? <ActivityIndicator color="#2A1A00" /> : <Text style={st.btnT}>Yes, introduce us</Text>}
              </LinearGradient>
            </Squeeze>
          </View>
        )}
      </View>
    </View>
  );
}

export default function Intros() {
  const router = useRouter();
  const [list, setList] = useState(null);
  const load = useCallback(async () => {
    try { setList(await api('/intros')); } catch (e) { toast(e.message); setList([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEvents((e) => { if (e === 'intro' || e === 'match') load(); });

  const onAnswer = async (id, yes) => {
    try {
      const upd = await api(`/intros/${id}/answer`, { method: 'POST', body: { yes } });
      if (!yes) { setList((l) => l.filter((x) => x.id !== id)); toast('Closed. They will never know.'); return; }
      setList((l) => l.map((x) => (x.id === id ? upd : x)));
    } catch (e) { toast(e.message); }
  };

  return (
    <Screen style={{ backgroundColor: INK }}>
      <LinearGradient colors={['#2B1C05', INK]} style={StyleSheet.absoluteFill} />
      <View style={st.head}>
        <IconButton icon="chevron-back" label="Back" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.replace('/black-ops'))} />
        <Text style={st.headT}>Introductions</Text>
        <View style={{ width: 48 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, maxWidth: 560, width: '100%', alignSelf: 'center', gap: 16 }}>
        <Text style={st.lead}>Hand-picked by your matchmaker. Neither of you sees the other until you both say yes, and a "not for me" is never shared.</Text>
        {list == null ? <ActivityIndicator color={G} style={{ marginTop: 40 }} /> : list.length ? (
          list.map((i) => <IntroCard key={i.id} intro={i} onAnswer={onAnswer} onOpen={(x) => router.push(`/chat/${x.matchId}`)} />)
        ) : (
          <View style={{ alignItems: 'center', padding: 30, gap: 10 }}>
            <Ionicons name="sparkles" size={40} color={G} />
            <Text style={[st.name, { textAlign: 'center' }]}>Your matchmaker is searching</Text>
            <Text style={[st.sub, { textAlign: 'center' }]}>Introductions arrive here, with a note on why. We will let you know.</Text>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, paddingVertical: 6 },
  headT: { color: '#fff', fontFamily: fonts.display, fontSize: 18 },
  lead: { color: MUTE, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 21 },
  card: { borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,200,61,0.3)', backgroundColor: 'rgba(255,255,255,0.04)' },
  photoWrap: { height: 300, backgroundColor: '#1E1405' },
  lock: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(11,5,7,0.7)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: 'rgba(255,200,61,0.35)' },
  lockT: { color: '#FFE08A', fontFamily: fonts.bold, fontSize: 12 },
  name: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 26, letterSpacing: -0.6 },
  sub: { color: MUTE, fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  eyebrow: { color: G, fontFamily: fonts.bold, fontSize: 11.5, letterSpacing: 1.5, textTransform: 'uppercase' },
  note: { color: '#fff', fontFamily: fonts.medium, fontSize: 16, lineHeight: 23, marginTop: 6 },
  btn: { minHeight: 50, borderRadius: 99, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  btnT: { color: '#2A1A00', fontFamily: fonts.bold, fontSize: 15 },
  no: { minHeight: 50, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  noT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  waiting: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 14, padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,200,61,0.08)' },
  waitT: { color: 'rgba(255,255,255,0.85)', fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, flex: 1 },
});
