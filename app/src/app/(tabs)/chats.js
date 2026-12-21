import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { remember } from '../../lib/cache';
import { useEvents, useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Ambient, Eyebrow, GRAD, RingAvatar, Squeeze, TAB_SPACE, Title } from '../../components/fancy';
import { Empty, Loading, Screen, T, fmtLeft, toast, useTick } from '../../components/ui';

const ago = (d) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 60e3));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.round(m / 60)}h`;
  return `${Math.round(m / 1440)}d`;
};
const preview = (m, meId) => {
  const l = m.lastMessage;
  const who = l.senderId === meId ? 'You: ' : '';
  if (l.kind === 'plan') return `${who}Date idea: ${l.body}`;
  if (l.kind === 'game') return 'This or That';
  if (l.kind === 'call') {
    const kind = l.meta?.video ? 'video call' : 'voice call';
    if (l.meta?.status === 'completed') return `${l.meta.video ? 'Video' : 'Voice'} call · ${Math.floor(l.meta.duration / 60)}:${String(l.meta.duration % 60).padStart(2, '0')}`;
    return l.senderId === meId ? `You called · no answer` : `Missed ${kind}`;
  }
  if (l.kind === 'comment' && l.meta?.prompt) return `${who}${l.body}`;
  return who + l.body;
};

export default function Chats() {
  const c = useTheme();
  const router = useRouter();
  const { me, refreshUnread } = useSession();
  const [list, setList] = useState(null);
  const [intros, setIntros] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  useTick(1000);

  const load = useCallback(async () => {
    try {
      const [l, i] = await Promise.all([api('/matches'), api('/intros').catch(() => [])]);
      setIntros(i.filter((x) => x.status === 'pending' && !x.mySay).length);
      remember(l.map((m) => m.other));
      setList(l);
      refreshUnread();
    } catch (e) {
      toast(e.message);
    }
  }, [refreshUnread]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEvents((e) => { if (['message', 'match', 'match:removed', 'message:update', 'read', 'intro'].includes(e)) load(); });

  const banner = intros ? (
    <Squeeze onPress={() => router.push('/intros')} label="See your introductions" scaleTo={0.98} style={{ marginBottom: 18, borderRadius: 22 }}>
      <LinearGradient colors={['#2B1C05', '#0B0507']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.intro}>
        <View style={st.introIc}><Ionicons name="people" size={20} color="#2A1A00" /></View>
        <View style={{ flex: 1 }}>
          <Text style={st.introT}>{intros === 1 ? 'Your matchmaker has an introduction' : `Your matchmaker has ${intros} introductions`}</Text>
          <Text style={st.introS}>Hand-picked for you. Say yes to meet.</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#FFC83D" />
      </LinearGradient>
    </Squeeze>
  ) : null;

  if (!list) return <Screen><Loading /></Screen>;
  const fresh = list.filter((m) => !m.lastMessage);
  const convs = list.filter((m) => m.lastMessage);
  if (!list.length && intros) return <Screen style={{ backgroundColor: 'transparent' }}><Ambient /><View style={{ padding: 18, maxWidth: 720, width: '100%', alignSelf: 'center' }}>{banner}</View><Empty icon="chatbubbles" title="No matches yet" body="When you and someone like each other, you'll be able to chat here."><T mute size={14}>Tip: liking a specific prompt with a comment gets far more replies.</T></Empty></Screen>;
  if (!list.length) return <Screen><Empty icon="chatbubbles" title="No matches yet" body="When you and someone like each other, you'll be able to chat here."><T mute size={14}>Tip: liking a specific prompt with a comment gets far more replies.</T></Empty></Screen>;

  return (
    <Screen style={{ backgroundColor: 'transparent' }}>
      <Ambient />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: TAB_SPACE + 10, maxWidth: 720, width: '100%', alignSelf: 'center' }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={c.brand} />}>
        <Title accent="talking." sub={`${list.length} ${list.length === 1 ? 'match' : 'matches'}. Conversations that start themselves.`}>Keep</Title>
        {banner}

        <Eyebrow style={{ marginTop: 8 }}>New matches · say hi within 24h</Eyebrow>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16, paddingBottom: 6, paddingRight: 8 }}>
          {fresh.length ? fresh.map((m) => {
            const left = m.expiresAt ? new Date(m.expiresAt).getTime() - Date.now() : null;
            const urgent = left != null && left < 3 * 36e5;
            return (
              <Squeeze key={m.id} label={`Chat with ${m.other.name}`} onPress={() => router.push(`/chat/${m.id}`)} style={{ alignItems: 'center', width: 84 }}>
                <RingAvatar uri={m.other.photos[0]} size={70} gold={urgent} />
                <View style={[st.timer, urgent && st.timerUrgent]}>
                  <Ionicons name={left == null ? 'infinite' : 'time'} size={11} color={urgent ? '#3B2600' : '#fff'} />
                  <Text style={[st.timerT, urgent && { color: '#3B2600' }]}>{left == null ? 'No rush' : fmtLeft(left)}</Text>
                </View>
                <Text style={st.freshName} numberOfLines={1}>{m.other.name}</Text>
              </Squeeze>
            );
          }) : <T mute size={14}>No new matches. Keep swiping.</T>}
        </ScrollView>

        <Eyebrow style={{ marginTop: 22 }}>Messages</Eyebrow>
        {convs.length ? convs.map((m) => {
          const yourTurn = m.lastMessage.senderId !== me.id;
          const plan = m.lastMessage.kind === 'plan';
          return (
            <Squeeze key={m.id} label={`Chat with ${m.other.name}`} scaleTo={0.98} onPress={() => router.push(`/chat/${m.id}`)} style={[st.row, m.unread ? st.rowHot : null]}>
              <RingAvatar uri={m.other.photos[0]} size={52} dim={!m.unread} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={st.name} numberOfLines={1}>{m.other.name}</Text>
                  <Text style={[st.time, m.unread && { color: c.pink }]}>{ago(m.lastMessage.createdAt)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                  {plan ? <Ionicons name="calendar" size={14} color={c.spark} /> : null}
                  <Text style={[st.prev, m.unread && { color: '#fff', fontFamily: fonts.medium }]} numberOfLines={1}>{preview(m, me.id)}</Text>
                </View>
              </View>
              {m.unread ? (
                <LinearGradient colors={GRAD} style={st.badge}><Text style={st.badgeT}>{m.unread}</Text></LinearGradient>
              ) : yourTurn ? <View style={st.turn}><Text style={st.turnT}>Your turn</Text></View> : null}
            </Squeeze>
          );
        }) : <T mute size={14}>Your conversations will show up here.</T>}
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  intro: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,200,61,0.5)' },
  introIc: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#FFC83D', alignItems: 'center', justifyContent: 'center' },
  introT: { color: '#fff', fontFamily: fonts.bold, fontSize: 15 },
  introS: { color: 'rgba(255,255,255,0.65)', fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: -10, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 99, backgroundColor: '#D81B4F', borderWidth: 2, borderColor: '#14030B' },
  timerUrgent: { backgroundColor: '#FFC83D' },
  timerT: { color: '#fff', fontFamily: fonts.bold, fontSize: 10.5 },
  freshName: { color: '#fff', fontFamily: fonts.bold, fontSize: 13, marginTop: 5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  rowHot: { backgroundColor: 'rgba(255,61,116,0.09)', borderColor: 'rgba(255,77,128,0.35)' },
  name: { color: '#fff', fontFamily: fonts.display, fontSize: 16, flexShrink: 1 },
  time: { color: 'rgba(255,255,255,0.45)', fontFamily: fonts.medium, fontSize: 12 },
  prev: { color: 'rgba(255,255,255,0.55)', fontFamily: fonts.body, fontSize: 14, flex: 1 },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  badgeT: { color: '#fff', fontFamily: fonts.bold, fontSize: 12 },
  turn: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, borderWidth: 1, borderColor: 'rgba(255,200,61,0.5)' },
  turnT: { color: '#FFC83D', fontFamily: fonts.bold, fontSize: 11 },
});
