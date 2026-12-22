import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Ambient, GRAD, RingAvatar, Squeeze, native, shadow } from '../../components/fancy';
import { useCall } from '../../lib/calls';
import { useScreen } from '../../lib/screen';
import { api } from '../../lib/api';
import { useEvents, useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Avatar, Button, Chip, Confirm, Field, H, IconButton, Loading, Row, Screen, Sheet, T, Verified, fmtLeft, toast, useTick } from '../../components/ui';

const REASONS = [['harassment', 'Harassment or hate'], ['inappropriate', 'Inappropriate messages or photos'], ['scam', 'Scam or asking for money'], ['fake', 'Fake profile'], ['safety', 'I feel unsafe'], ['other', 'Something else']];

const REACTIONS = ['❤️', '😂', '😮', '🔥', '👏', '😢'];
const timeOf = (d) => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayKey = (d) => new Date(d).toDateString();
function dayLabel(d) {
  const x = new Date(d);
  const today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (x.toDateString() === today.toDateString()) return 'Today';
  if (x.toDateString() === y.toDateString()) return 'Yesterday';
  const opts = { weekday: 'long', day: 'numeric', month: 'short' };
  if (x.getFullYear() !== today.getFullYear()) opts.year = 'numeric';
  return x.toLocaleDateString([], opts);
}
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** A call in the history: centred, with a one-tap call back. */
function CallLog({ m, mine, other, onCallBack }) {
  const c = useTheme();
  const { video, status, duration } = m.meta || {};
  const ok = status === 'completed';
  const text = ok ? `${video ? 'Video date' : 'Voice call'} · ${clock(duration || 0)}`
    : mine ? (status === 'declined' ? `${other.name} couldn't pick up` : 'No answer')
      : `Missed ${video ? 'video date' : 'call'}`;
  const tone = ok ? '#3BE38B' : mine ? c.mute : '#FF6B7E';
  return (
    <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 8, paddingRight: 6, paddingVertical: 6, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginVertical: 4 }}>
      <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: `${tone}22` }}>
        <Ionicons name={video ? (ok ? 'videocam' : 'videocam-off') : ok ? 'call' : 'call-outline'} size={15} color={tone} />
      </View>
      <View>
        <T size={14} weight="700">{text}</T>
        <T size={11} mute>{timeOf(m.createdAt)}</T>
      </View>
      <Squeeze onPress={() => onCallBack(!!video)} label={`Call ${other.name} back`} style={{ marginLeft: 6, paddingHorizontal: 12, height: 32, borderRadius: 16, backgroundColor: c.brand, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ionicons name={video ? 'videocam' : 'call'} size={13} color="#fff" />
        <T size={12} weight="700" color="#fff">Call back</T>
      </Squeeze>
    </View>
  );
}

/** Three dots that bounce while they type. */
function TypingDots() {
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const l = Animated.loop(Animated.stagger(140, dots.map((v) => Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: native }),
    ]))));
    l.start();
    return () => l.stop();
  }, [dots]);
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 5, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 22, borderBottomLeftRadius: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginTop: 4 }}>
      {dots.map((v, i) => (
        <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF9AB6', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }] }} />
      ))}
    </View>
  );
}

/** One line of the conversation: day separator, the bubble, reactions, time and "Seen". */
function MessageRow({ m, mine, fresh, dayBreak, showTime, receipt, other, myId, onReact, onPick, children }) {
  const c = useTheme();
  const v = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  const heart = useRef(new Animated.Value(0)).current;
  const lastTap = useRef(0);
  useEffect(() => { if (fresh) Animated.spring(v, { toValue: 1, friction: 7, tension: 90, useNativeDriver: native }).start(); }, [fresh, v]);
  const reactable = m.kind !== 'call';
  const tap = () => {
    if (!reactable) return;
    const t = Date.now();
    if (t - lastTap.current < 300) {
      lastTap.current = 0;
      onReact(m, '❤️', true);
      heart.setValue(0);
      Animated.sequence([
        Animated.spring(heart, { toValue: 1, friction: 4, tension: 140, useNativeDriver: native }),
        Animated.timing(heart, { toValue: 0, duration: 260, delay: 260, useNativeDriver: native }),
      ]).start();
    } else lastTap.current = t;
  };
  const counts = {};
  Object.values(m.reactions || {}).forEach((e) => { counts[e] = (counts[e] || 0) + 1; });
  const emojis = Object.keys(counts);
  const minePick = m.reactions?.[myId];
  return (
    <View>
      {dayBreak ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.08)' }} />
          <T size={11} weight="700" mute style={{ letterSpacing: 1.2 }}>{dayLabel(m.createdAt).toUpperCase()}</T>
          <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.08)' }} />
        </View>
      ) : null}
      <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
        <Pressable onPress={tap} onLongPress={reactable ? () => onPick(m) : undefined} delayLongPress={320} accessibilityHint={reactable ? 'Double tap to love, hold to react' : undefined} style={{ alignSelf: m.kind === 'plan' || m.kind === 'game' ? 'stretch' : m.kind === 'call' ? 'center' : mine ? 'flex-end' : 'flex-start', maxWidth: m.kind === 'plan' || m.kind === 'game' || m.kind === 'call' ? '100%' : '82%', ...(Platform.OS === 'web' ? { userSelect: 'none' } : {}) }}>
          {children}
          <Animated.View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -22, opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.25] }) }] }}>
            <Text style={{ fontSize: 40 }}>❤️</Text>
          </Animated.View>
        </Pressable>
        {emojis.length ? (
          <Pressable onPress={() => minePick && onReact(m, null)} accessibilityRole="button" accessibilityLabel={minePick ? 'Remove your reaction' : 'Reactions'}
            style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: -8, marginHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 99, backgroundColor: '#2E0F21', borderWidth: 1, borderColor: minePick ? 'rgba(255,77,128,0.6)' : 'rgba(255,255,255,0.14)', ...shadow('#000', 4, 10, 0.4) }}>
            {emojis.map((e) => <Text key={e} style={{ fontSize: 13 }}>{e}</Text>)}
            {Object.values(counts).some((n) => n > 1) || emojis.length > 1 ? <T size={11} weight="700" mute style={{ marginLeft: 2 }}>{Object.keys(m.reactions).length}</T> : null}
          </Pressable>
        ) : null}
        {showTime && m.kind !== 'call' ? (
          <Row gap={4} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 4, marginHorizontal: 6 }}>
            <T size={11} mute>{timeOf(m.createdAt)}</T>
            {receipt ? <><Ionicons name={receipt === 'Seen' ? 'checkmark-done' : 'checkmark'} size={13} color={receipt === 'Seen' ? c.brandHi : c.mute} /><T size={11} weight="700" color={receipt === 'Seen' ? c.brandHi : c.mute}>{receipt}</T></> : null}
          </Row>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** Hold a message to react: the chat dims and the reactions spring up above it. */
function ReactionPicker({ m, mine, current, onPick, onClose }) {
  const c = useTheme();
  const items = useRef(REACTIONS.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!m) return;
    items.forEach((v) => v.setValue(0));
    Animated.stagger(35, items.map((v) => Animated.spring(v, { toValue: 1, friction: 5, tension: 160, useNativeDriver: native }))).start();
  }, [m, items]);
  if (!m) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityLabel="Close reactions" style={{ flex: 1, backgroundColor: 'rgba(10,1,6,0.72)', justifyContent: 'center', padding: 24, ...(Platform.OS === 'web' ? { backdropFilter: 'blur(10px)' } : {}) }}>
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: 420, alignItems: mine ? 'flex-end' : 'flex-start' }}>
          <View style={{ flexDirection: 'row', gap: 4, padding: 6, borderRadius: 99, backgroundColor: '#2E0F21', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', marginBottom: 10, ...shadow('#000', 10, 30, 0.5) }}>
            {REACTIONS.map((e, i) => (
              <Animated.View key={e} style={{ transform: [{ scale: items[i] }] }}>
                <Pressable onPress={() => onPick(e)} accessibilityRole="button" accessibilityLabel={`React ${e}`} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e || pressed ? 'rgba(255,77,128,0.25)' : 'transparent', transform: [{ scale: pressed ? 1.25 : 1 }] })}>
                  <Text style={{ fontSize: 26 }}>{e}</Text>
                </Pressable>
              </Animated.View>
            ))}
          </View>
          <View style={{ maxWidth: '86%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 22, backgroundColor: mine ? c.brand : '#2E0F21', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }}>
            <T size={15} color="#fff" numberOfLines={6}>{m.body}</T>
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

function Bubble({ m, mine, other, me, onPlan, onPlay, onSharePlan, onCallBack }) {
  const c = useTheme();
  const box = { alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? c.brand : 'rgba(255,255,255,0.08)', borderWidth: mine ? 0 : 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 22, borderBottomRightRadius: mine ? 6 : 22, borderBottomLeftRadius: mine ? 22 : 6, paddingVertical: 10, paddingHorizontal: 14, overflow: 'hidden' };
  const fg = mine ? '#fff' : c.ink;
  const card = { alignSelf: 'stretch', borderWidth: 1, borderColor: m.kind === 'plan' ? 'rgba(255,200,61,0.45)' : 'rgba(255,77,128,0.35)', borderRadius: 22, padding: 16, backgroundColor: m.kind === 'plan' ? 'rgba(255,200,61,0.07)' : 'rgba(255,61,116,0.07)' };

  if (m.kind === 'call') return <CallLog m={m} mine={mine} other={other} onCallBack={onCallBack} />;
  if (m.kind === 'plan') {
    const st = m.meta?.status;
    return (
      <View style={card}>
        <T size={11} weight="700" color={c.spark} style={{ letterSpacing: 1.4 }}>DATE IDEA{m.meta?.when ? ` · ${m.meta.when.toUpperCase()}` : ''}</T>
        <Row style={{ marginTop: 4 }}><Ionicons name="calendar" size={20} color={c.spark} /><T weight="800" size={19} style={{ flex: 1 }}>{m.body}</T></Row>
        {m.meta?.text ? <T mute size={14} style={{ marginTop: 4 }}>{m.meta.text}</T> : null}
        <View style={{ marginTop: 10 }}>
          {st === 'accepted' ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <T weight="700" color={c.brand}>{mine ? `${other.name} said yes` : 'You said yes'}</T>
              <Button title="Share plan" icon="shield-checkmark" variant="soft" small onPress={() => onSharePlan(m)} />
            </Row>
          ) : st === 'declined' ? <T mute>{mine ? `${other.name} can't make this one` : 'You passed on this one'}</T>
            : mine ? <T mute>Waiting for {other.name}</T> : (
              <Row><Button title="I'm in" small onPress={() => onPlan(m, true)} /><Button title="Not this one" variant="soft" small onPress={() => onPlan(m, false)} /></Row>
            )}
        </View>
      </View>
    );
  }
  if (m.kind === 'game') {
    const meta = m.meta || {};
    if (meta.status === 'waiting') {
      return (
        <View style={card}>
          <Row><Ionicons name="dice" size={18} color={c.brand} /><T weight="800" color={c.brand}>This or That</T></Row>
          {mine ? <T mute style={{ marginTop: 6 }}>Waiting for {other.name} to play.</T> : (
            <><T style={{ marginTop: 6 }}>{other.name} answered five quick questions. Play to see how much you agree.</T><Button title="Play" small style={{ alignSelf: 'flex-start', marginTop: 10 }} onPress={onPlay} /></>
          )}
        </View>
      );
    }
    const mineP = meta.picks?.[me.id] || [];
    const otherId = Object.keys(meta.picks || {}).find((k) => k !== me.id);
    const theirs = meta.picks?.[otherId] || [];
    return (
      <View style={card}>
        <T weight="800" color={c.brand}>This or That: you agree on {meta.agree} of {meta.questions?.length}</T>
        {(meta.questions || []).map((q, i) => (
          <T key={i} size={14} style={{ marginTop: 4 }}>
            {mineP[i] === theirs[i] ? <T size={14} weight="800" color={c.brand}>Both: {q[mineP[i]]}</T> : `You: ${q[mineP[i]]} · ${other.name}: ${q[theirs[i]]}`}
          </T>
        ))}
      </View>
    );
  }
  return (
    <View style={box}>
      {mine ? <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
      {m.kind === 'comment' && m.meta ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: fg, paddingLeft: 8, marginBottom: 6, opacity: 0.85 }}>
          <T size={12} color={fg} weight="700">{m.meta.prompt}</T>
          <T size={13} color={fg}>{m.meta.answer}</T>
        </View>
      ) : null}
      <T size={15} color={fg}>{m.body}</T>
    </View>
  );
}

export default function Chat() {
  const { id, safety } = useLocalSearchParams();
  const calls = useCall();
  const narrow = useScreen().width < 380; // small phones get slimmer header buttons
  const c = useTheme();
  const router = useRouter();
  const { me, sendTyping, refreshUnread } = useSession();
  const [match, setMatch] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [sheet, setSheet] = useState(null); // 'game' | 'plan' | 'safety' | 'report' | 'unmatch'
  const [ideas, setIdeas] = useState([]);
  const [tot, setTot] = useState(null);
  const [picks, setPicks] = useState([]);
  const [custom, setCustom] = useState('');
  const [picking, setPicking] = useState(null);
  const [online, setOnline] = useState(false);
  const seenIds = useRef(null); // messages that were there when the chat opened don't animate in
  const listRef = useRef(null);
  const typingTimer = useRef(null);
  const lastTyping = useRef(0);
  useTick(1000);

  const load = useCallback(async () => {
    try {
      const [m, list] = await Promise.all([api(`/matches/${id}`), api(`/matches/${id}/messages`)]);
      setMatch(m);
      setOnline(!!m.online);
      if (!seenIds.current) seenIds.current = new Set(list.map((x) => x.id));
      setMsgs(list);
      refreshUnread();
    } catch (e) {
      toast(e.message);
      router.back();
    }
  }, [id, refreshUnread, router]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (match && safety) setSheet('safety'); }, [!!match]); // eslint-disable-line react-hooks/exhaustive-deps

  useEvents((event, p) => {
    if (event === 'message' && p.matchId === id) {
      setTyping(false);
      if (p.senderId !== me.id) setOnline(true);
      setMsgs((cur) => (cur.some((x) => x.id === p.id) ? cur : [...cur, p]));
      api(`/matches/${id}/messages`).then(setMsgs).catch(() => {}); // marks them read
    }
    if (event === 'message:update' && p.matchId === id) setMsgs((cur) => cur.map((x) => (x.id === p.id ? p : x)));
    if (event === 'read' && p.matchId === id) setMsgs((cur) => cur.map((x) => (x.senderId === me.id && !x.readAt ? { ...x, readAt: new Date().toISOString() } : x)));
    if (event === 'typing' && p.matchId === id) {
      setTyping(true);
      setOnline(true);
      clearTimeout(typingTimer.current);
      typingTimer.current = setTimeout(() => setTyping(false), 3500);
    }
    if (event === 'match:removed' && p.matchId === id) {
      toast('This match has ended.');
      router.back();
    }
  });

  if (!match) return <Screen><Loading /></Screen>;
  const o = match.other;

  const send = async (body = text.trim()) => {
    if (!body) return;
    setText('');
    try {
      const m = await api(`/matches/${id}/messages`, { method: 'POST', body: { body } });
      setMsgs((cur) => [...cur, m]);
      if (match.expiresAt) setMatch({ ...match, expiresAt: null });
    } catch (e) {
      toast(e.message);
      setText(body);
    }
  };
  const onType = (v) => {
    setText(v);
    if (Date.now() - lastTyping.current > 2500) { lastTyping.current = Date.now(); sendTyping(id); }
  };
  const respondPlan = async (m, accept) => {
    try {
      const up = await api(`/messages/${m.id}/plan-response`, { method: 'POST', body: { accept } });
      setMsgs((cur) => cur.map((x) => (x.id === up.id ? up : x)));
    } catch (e) { toast(e.message); }
  };
  const openPlan = async () => {
    setSheet('plan');
    try { setIdeas(await api(`/matches/${id}/date-ideas`)); } catch (e) { toast(e.message); }
  };
  const sendPlan = async (title, text2) => {
    setSheet(null);
    try {
      const m = await api(`/matches/${id}/plan`, { method: 'POST', body: { title, text: text2 } });
      setMsgs((cur) => [...cur, m]);
      setCustom('');
    } catch (e) { toast(e.message); }
  };
  const openGame = async () => {
    try {
      setTot(await api('/this-or-that'));
      setPicks([]);
      setSheet('game');
    } catch (e) { toast(e.message); }
  };
  const pick = async (j) => {
    const next = [...picks, j];
    setPicks(next);
    if (next.length < tot.length) return;
    setSheet(null);
    try {
      const m = await api(`/matches/${id}/game`, { method: 'POST', body: { picks: next } });
      setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur.map((x) => (x.id === m.id ? m : x)) : [...cur, m]));
    } catch (e) { toast(e.message); }
  };
  const sharePlan = async (m) => {
    try {
      await Share.share({ message: `I'm going on a date with ${o.name} from Perfect Matchup: ${m.body}${m.meta?.when ? `, ${m.meta.when}` : ''}. I'll check in with you after.` });
    } catch {
      toast('Sharing is not available here.');
    }
  };
  const callNow = (video) => {
    if (!calls?.supported) { toast('Calls need a newer browser or the Perfect Matchup app.'); return; }
    if (calls.call) return;
    setSheet(null);
    calls.start(id, { id: o.id, name: o.name, photo: o.photos[0] }, video);
  };
  const react = async (m, emoji, onlyAdd) => {
    setPicking(null);
    const prev = m.reactions || {};
    const nextEmoji = onlyAdd ? emoji : prev[me.id] === emoji ? null : emoji;
    if (onlyAdd && prev[me.id] === emoji) return;
    const reactions = { ...prev };
    if (nextEmoji) reactions[me.id] = nextEmoji; else delete reactions[me.id];
    setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions } : x)));
    try {
      const up = await api(`/messages/${m.id}/react`, { method: 'POST', body: { emoji: nextEmoji } });
      setMsgs((cur) => cur.map((x) => (x.id === up.id ? up : x)));
    } catch (e) {
      setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, reactions: prev } : x)));
      toast(e.message);
    }
  };
  const extend = async () => {
    try { setMatch(await api(`/matches/${id}/extend`, { method: 'POST' })); toast('Match extended by 24 hours.'); } catch (e) { toast(e.message); }
  };
  const report = async (reason) => {
    try {
      await api('/reports', { method: 'POST', body: { userId: o.id, reason } });
      setSheet(null);
      toast('Thanks for telling us. They have been blocked.');
      router.back();
    } catch (e) { toast(e.message); }
  };
  const unmatch = async () => {
    try { await api(`/matches/${id}`, { method: 'DELETE' }); setSheet(null); router.back(); } catch (e) { toast(e.message); }
  };

  const ice = [
    o.prompts[0] && `${o.prompts[0].a.split(/[.!?]/)[0]}? Tell me more.`,
    o.tags[0] && `A fellow ${o.tags[0].toLowerCase()} fan? What got you into it?`,
    o.prompts[1] && `“${o.prompts[1].q}” — great answer. Mine would be…`,
  ].filter(Boolean);
  const lastMineId = [...msgs].reverse().find((m) => m.senderId === me.id && m.kind !== 'call')?.id;
  const waitingGame = msgs.find((m) => m.kind === 'game' && m.meta?.status === 'waiting');

  return (
    <Screen>
      <Ambient photo={o.photos[0]} opacity={0.16} />
      <Row gap={4} style={{ paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)', backgroundColor: 'rgba(30,8,20,0.72)', ...(Platform.OS === 'web' ? { backdropFilter: 'blur(16px)' } : {}) }}>
        <IconButton icon="chevron-back" label="Back" size={narrow ? 38 : 48} onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))} />
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${o.name}'s profile`} onPress={() => router.push(`/profile/${o.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <View>
            <RingAvatar uri={o.photos[0]} size={narrow ? 32 : 38} />
            {online ? <View style={{ position: 'absolute', right: 1, bottom: 1, width: 13, height: 13, borderRadius: 7, backgroundColor: '#3BE38B', borderWidth: 2.5, borderColor: '#1E0814' }} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Row gap={6}><T weight="800">{o.name}</T>{o.verified ? <Verified size={16} /> : null}</Row>
            <T size={13} mute={!typing && !online} color={typing ? c.pink : online ? '#3BE38B' : undefined} numberOfLines={1}>
              {typing ? 'typing…' : online ? 'Online now' : match.expiresAt ? `${fmtLeft(new Date(match.expiresAt) - Date.now())} left to say hi` : o.compat != null ? `${o.compat}% match` : ''}
            </T>
          </View>
        </Pressable>
        <IconButton icon="call" label={`Voice call ${o.name}`} size={narrow ? 36 : 42} iconSize={narrow ? 18 : 20} onPress={() => callNow(false)} />
        <IconButton icon="videocam" label={`Video date with ${o.name}`} size={narrow ? 36 : 42} iconSize={narrow ? 20 : 22} onPress={() => callNow(true)} />
        <IconButton icon="shield-checkmark" label="Safety tools" size={narrow ? 38 : 48} onPress={() => setSheet('safety')} />
      </Row>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 12, gap: 6, flexGrow: 1, maxWidth: 720, width: '100%', alignSelf: 'center' }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListHeaderComponent={!msgs.length ? (
            <View style={{ backgroundColor: c.soft, borderRadius: 18, padding: 18, alignItems: 'center', marginBottom: 8 }}>
              <Avatar uri={o.photos[0]} size={72} />
              {o.openingMove ? (
                <>
                  <T size={13} mute style={{ marginTop: 8 }}>{o.name}'s opening move</T>
                  <H size={18} center style={{ marginVertical: 4 }}>{o.openingMove}</H>
                  <T size={14} mute center>Answer it to start the chat.</T>
                </>
              ) : <T style={{ marginTop: 8 }} center>Say hi to {o.name}.</T>}
              {match.expiresAt && !match.extended ? <Button title="Extend 24 hours" icon="time" variant="soft" small style={{ marginTop: 12 }} onPress={extend} /> : null}
            </View>
          ) : null}
          renderItem={({ item, index }) => {
            const prev = msgs[index - 1];
            const next = msgs[index + 1];
            const mine = item.senderId === me.id;
            const showTime = !next || next.senderId !== item.senderId || new Date(next.createdAt) - new Date(item.createdAt) > 10 * 60e3 || dayKey(next.createdAt) !== dayKey(item.createdAt);
            return (
              <MessageRow m={item} mine={mine} other={o} myId={me.id} fresh={!!seenIds.current && !seenIds.current.has(item.id)}
                dayBreak={!prev || dayKey(prev.createdAt) !== dayKey(item.createdAt)} showTime={showTime}
                receipt={item.id === lastMineId ? (item.readAt ? 'Seen' : 'Delivered') : null}
                onReact={react} onPick={setPicking}>
                <Bubble m={item} mine={mine} other={o} me={me} onPlan={respondPlan} onPlay={openGame} onSharePlan={sharePlan} onCallBack={callNow} />
              </MessageRow>
            );
          }}
          ListFooterComponent={typing ? <TypingDots /> : null}
        />
        {msgs.length < 3 && ice.length ? (
          <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>
            {ice.map((t) => <Chip key={t} label={t} small onPress={() => setText(t)} />)}
          </ScrollView>
        ) : null}
        <View style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: 10, width: '100%', maxWidth: 740, alignSelf: 'center' }}>
          <Row gap={2} style={{ padding: 4, borderRadius: 28, backgroundColor: 'rgba(46,15,33,0.82)', borderWidth: 1, borderColor: text.trim() ? 'rgba(255,77,128,0.5)' : 'rgba(255,255,255,0.1)', ...(Platform.OS === 'web' ? { backdropFilter: 'blur(16px)' } : {}) }}>
            <IconButton icon="dice" label={waitingGame && waitingGame.senderId !== me.id ? 'Answer This or That' : 'Play This or That'} size={40} iconSize={20} onPress={openGame} disabled={!!waitingGame && waitingGame.senderId === me.id} />
            <IconButton icon="calendar" label="Plan a date" size={40} iconSize={20} onPress={openPlan} />
            <TextInput
              value={text}
              onChangeText={onType}
              onSubmitEditing={() => send()}
              placeholder={`Message ${o.name}`}
              placeholderTextColor={c.mute}
              returnKeyType="send"
              maxLength={2000}
              accessibilityLabel="Message"
              style={{ flex: 1, minWidth: 0, minHeight: 40, color: c.ink, paddingHorizontal: 8, fontSize: 16, fontFamily: fonts.body, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }}
            />
            <Squeeze onPress={() => send()} disabled={!text.trim()} label="Send" style={[{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, text.trim() ? shadow('rgba(255,61,116,0.6)', 4, 16) : null]}>
              <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Ionicons name="arrow-up" size={20} color="#fff" />
            </Squeeze>
          </Row>
        </View>
      </KeyboardAvoidingView>

      <Sheet visible={sheet === 'game'} onClose={() => setSheet(null)} title={`This or That with ${o.name}`}>
        {tot && picks.length < tot.length ? (
          <>
            <T mute style={{ marginBottom: 12 }}>Question {picks.length + 1} of {tot.length}</T>
            <Row gap={10}>
              {tot[picks.length].map((label, j) => <Button key={label} title={label} variant="soft" style={{ flex: 1 }} onPress={() => pick(j)} />)}
            </Row>
          </>
        ) : null}
      </Sheet>

      <Sheet visible={sheet === 'plan'} onClose={() => setSheet(null)} title={`Plan a date with ${o.name}`}>
        <T mute size={14} style={{ marginBottom: 10 }}>Ideas based on what you both like. {o.name} can say yes with one tap.</T>
        <ScrollView style={{ maxHeight: 360 }}>
          {ideas.map((d) => (
            <Pressable key={d.title} accessibilityRole="button" onPress={() => sendPlan(d.title, d.text)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ flex: 1 }}><T weight="700">{d.title}</T><T mute size={14}>{d.text}</T></View>
              <Ionicons name="send" size={18} color={c.brand} />
            </Pressable>
          ))}
          <Field label="Or suggest your own" value={custom} onChangeText={setCustom} placeholder="Dinner at the ramen place, Friday 7pm" style={{ marginTop: 12 }} maxLength={80} />
          <Button title="Send idea" disabled={!custom.trim()} onPress={() => sendPlan(custom.trim())} />
        </ScrollView>
      </Sheet>

      <Sheet visible={sheet === 'safety'} onClose={() => setSheet(null)} title="Date safety">
        {[
          ['share-social', 'Share my date plan', 'Send who, where and when to a friend you trust.', () => sharePlan(msgs.find((m) => m.kind === 'plan' && m.meta?.status === 'accepted') || { body: 'a first date' })],
          ['videocam', 'Video date first', 'See it is really them before you meet. Private, in the app, never recorded.', () => callNow(true)],
          ['heart-dislike', `Unmatch ${o.name}`, 'They will disappear from your matches.', () => setSheet('unmatch')],
          ['flag', `Report ${o.name}`, 'Private. They are blocked straight away and never told who reported.', () => setSheet('report')],
        ].map(([icon, title, body, fn]) => (
          <Pressable key={title} accessibilityRole="button" onPress={fn} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <Ionicons name={icon} size={22} color={c.brand} />
            <View style={{ flex: 1 }}><T weight="700">{title}</T><T mute size={14}>{body}</T></View>
          </Pressable>
        ))}
        <T mute size={13} style={{ marginTop: 12 }}>In an emergency, call your local emergency number.</T>
      </Sheet>

      <Sheet visible={sheet === 'report'} onClose={() => setSheet(null)} title={`Report ${o.name}`}>
        {REASONS.map(([k, l]) => <Button key={k} title={l} variant="soft" style={{ marginBottom: 8 }} onPress={() => report(k)} />)}
      </Sheet>
      <ReactionPicker m={picking} mine={picking?.senderId === me.id} current={picking?.reactions?.[me.id]} onPick={(e) => react(picking, e)} onClose={() => setPicking(null)} />
      <Confirm visible={sheet === 'unmatch'} title={`Unmatch ${o.name}?`} body="The chat will close for both of you. This cannot be undone." confirm="Unmatch" danger onConfirm={unmatch} onCancel={() => setSheet(null)} />
    </Screen>
  );
}
