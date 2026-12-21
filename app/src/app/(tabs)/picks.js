import { useCallback, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../lib/api';
import { remember } from '../../lib/cache';
import { useEvents } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Loading, Screen, T, fmtLeft, toast, useTick } from '../../components/ui';
import { Ionicons } from '@expo/vector-icons';
import { Ambient, Eyebrow, Squeeze, TAB_SPACE, Title, shadow } from '../../components/fancy';

function Tile({ photo, blur, onPress, title, chip, gold, wide, label }) {
  return (
    <Squeeze label={label || title} onPress={onPress} scaleTo={0.96} box={[st.box, wide && st.wide]} style={[st.tile, gold && wide ? st.hero : null]}>
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} blurRadius={blur ? 30 : 0} /> : null}
      <LinearGradient colors={['transparent', 'rgba(10,2,6,.85)']} style={st.shade} />
      {gold ? <Text style={[st.chip, st.gold, { position: 'absolute', top: 10, left: 10 }]}>{gold}</Text> : null}
      <View style={{ position: 'absolute', left: 10, right: 10, bottom: 10 }}>
        <Text style={st.title}>{title}</Text>
        {chip ? <Text style={[st.chip, { alignSelf: 'flex-start', marginTop: 4 }]}>{chip}</Text> : null}
      </View>
      {blur ? <View style={st.lock}><Ionicons name="lock-closed" size={20} color="#fff" /></View> : null}
    </Squeeze>
  );
}

export default function Picks() {
  const c = useTheme();
  const router = useRouter();
  const [likes, setLikes] = useState(null);
  const [picks, setPicks] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  useTick(1000);

  const load = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([api('/likes'), api('/picks')]);
      remember(l.likes.filter((x) => x.profile).map((x) => x.profile));
      remember(p.picks);
      setLikes(l);
      setPicks(p);
    } catch (e) {
      toast(e.message);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEvents((e) => { if (e === 'liked' || e === 'swiped' || e === 'match') load(); });

  const reveal = async (key) => {
    try {
      const p = await api(`/likes/${key}/reveal`, { method: 'POST' });
      remember([p]);
      await load();
      router.push(`/profile/${p.id}`);
    } catch (e) {
      toast(e.message);
    }
  };

  if (!likes || !picks) return <Screen><Loading /></Screen>;
  const left = new Date(picks.nextDropAt).getTime() - Date.now();

  const n = likes.likes.length;
  return (
    <Screen style={{ backgroundColor: 'transparent' }}>
      <Ambient photo={picks.picks[0]?.photos?.[0]} opacity={0.3} />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: TAB_SPACE + 10, maxWidth: 720, width: '100%', alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.brand} />}>
        <Title accent="for you." sub="Hand-picked each day, ranked by your Vibe answers.">Chosen</Title>

        <View style={st.clock}>
          <View style={st.clockIc}><Ionicons name="hourglass" size={18} color="#3B2600" /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.clockK}>Next picks drop in</Text>
            <Text style={st.clockT}>{fmtLeft(left)}</Text>
          </View>
          <Text style={st.clockN}>{picks.picks.length} today</Text>
        </View>

        <Eyebrow>Today's picks</Eyebrow>
        {picks.picks.length ? (
          <View style={st.grid}>
            {picks.picks.map((p, i) => (
              <Tile key={p.id} wide={i === 0} photo={p.photos[0]} title={`${p.name}, ${p.age}`} gold={i === 0 ? '★ Most compatible' : p.compat != null ? `${p.compat}%` : null} chip={i === 0 && p.compat != null ? `${p.compat}% match` : p.job} onPress={() => router.push(`/profile/${p.id}`)} />
            ))}
          </View>
        ) : <T mute>You have seen all of today's picks. Come back when the timer runs out.</T>}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 26 }}>
          <Eyebrow style={{ marginBottom: 0 }}>Liked you</Eyebrow>
          {n ? <View style={st.count}><Ionicons name="heart" size={12} color="#fff" /><Text style={st.countT}>{n}</Text></View> : null}
        </View>
        <Text style={st.sub}>{n ? `${n} ${n === 1 ? 'person likes' : 'people like'} you. ${likes.revealsLeft == null ? 'With your membership you see everyone.' : `${likes.revealsLeft} free reveal${likes.revealsLeft === 1 ? '' : 's'} left today.`}` : 'No new likes yet. Complete your profile and answer Vibe questions to get more.'}</Text>
        {likes.revealsLeft != null && likes.likes.some((l) => !l.revealed) ? (
          <Squeeze onPress={() => router.push('/membership?plan=plus')} label="See everyone who likes you with Plus" scaleTo={0.97} style={st.unlock}>
            <Ionicons name="eye" size={16} color="#3B2600" />
            <Text style={st.unlockT}>See everyone who likes you with Plus</Text>
            <Ionicons name="arrow-forward" size={15} color="#3B2600" />
          </Squeeze>
        ) : null}
        <View style={st.grid}>
          {likes.likes.map((l) => l.revealed ? (
            <Tile key={l.key} photo={l.profile.photos[0]} title={`${l.profile.name}, ${l.profile.age}`} chip={l.spark ? '★ Sent you a Spark' : 'Likes you'} gold={l.profile.compat != null ? `${l.profile.compat}%` : null} onPress={() => router.push(`/profile/${l.profile.id}`)} />
          ) : (
            <Tile key={l.key} photo={l.blurPhoto} blur title="Someone" chip={l.spark ? '★ Spark · tap to reveal' : 'Tap to reveal'} label="Reveal who liked you" onPress={() => reveal(l.key)} />
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  box: { width: '48.4%', aspectRatio: 3 / 4 },
  tile: { borderRadius: 24, overflow: 'hidden', backgroundColor: '#2E0F21', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  wide: { width: '100%', aspectRatio: 4 / 5 },
  hero: { borderColor: 'rgba(255,200,61,0.6)', ...shadow('rgba(255,200,61,0.3)', 16, 40, 0.35) },
  shade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  title: { color: '#fff', fontSize: 18, fontFamily: fonts.displayHeavy, letterSpacing: -0.4 },
  chip: { color: '#fff', fontSize: 12, fontFamily: fonts.medium, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.16)', overflow: 'hidden' },
  gold: { backgroundColor: '#FFC83D', color: '#3B2600', fontFamily: fonts.bold },
  lock: { position: 'absolute', top: '38%', alignSelf: 'center', width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  clock: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, marginBottom: 22, backgroundColor: 'rgba(255,200,61,0.08)', borderWidth: 1, borderColor: 'rgba(255,200,61,0.3)' },
  clockIc: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#FFC83D', alignItems: 'center', justifyContent: 'center' },
  clockK: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.medium, fontSize: 12.5 },
  clockT: { color: '#FFC83D', fontFamily: fonts.displayHeavy, fontSize: 22, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  clockN: { color: '#fff', fontFamily: fonts.bold, fontSize: 13 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, backgroundColor: '#D81B4F' },
  countT: { color: '#fff', fontFamily: fonts.bold, fontSize: 12 },
  unlock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFC83D', borderRadius: 99, paddingVertical: 11, paddingHorizontal: 16, marginBottom: 14 },
  unlockT: { color: '#3B2600', fontFamily: fonts.bold, fontSize: 14 },
  sub: { color: 'rgba(255,255,255,0.6)', fontFamily: fonts.body, fontSize: 14, marginTop: 6, marginBottom: 12 },
});
