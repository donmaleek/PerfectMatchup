import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { GRAD, RingAvatar } from '../../components/fancy';
import { api } from '../../lib/api';
import { useEvents, useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Avatar, Button, Chip, Confirm, Field, H, IconButton, Loading, Row, Screen, Sheet, T, Verified, fmtLeft, toast, useTick } from '../../components/ui';

const REASONS = [['harassment', 'Harassment or hate'], ['inappropriate', 'Inappropriate messages or photos'], ['scam', 'Scam or asking for money'], ['fake', 'Fake profile'], ['safety', 'I feel unsafe'], ['other', 'Something else']];

function Bubble({ m, mine, other, me, onPlan, onPlay, onSharePlan }) {
  const c = useTheme();
  const box = { maxWidth: '82%', alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: mine ? c.brand : 'rgba(255,255,255,0.08)', borderWidth: mine ? 0 : 1, borderColor: 'rgba(255,255,255,0.1)', borderRadius: 22, borderBottomRightRadius: mine ? 6 : 22, borderBottomLeftRadius: mine ? 22 : 6, paddingVertical: 10, paddingHorizontal: 14, overflow: 'hidden' };
  const fg = mine ? '#fff' : c.ink;
  const card = { alignSelf: 'stretch', borderWidth: 1, borderColor: m.kind === 'plan' ? 'rgba(255,200,61,0.45)' : 'rgba(255,77,128,0.35)', borderRadius: 22, padding: 16, backgroundColor: m.kind === 'plan' ? 'rgba(255,200,61,0.07)' : 'rgba(255,61,116,0.07)' };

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
  const { id } = useLocalSearchParams();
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
  const listRef = useRef(null);
  const typingTimer = useRef(null);
  const lastTyping = useRef(0);
  useTick(1000);

  const load = useCallback(async () => {
    try {
      const [m, list] = await Promise.all([api(`/matches/${id}`), api(`/matches/${id}/messages`)]);
      setMatch(m);
      setMsgs(list);
      refreshUnread();
    } catch (e) {
      toast(e.message);
      router.back();
    }
  }, [id, refreshUnread, router]);
  useEffect(() => { load(); }, [load]);

  useEvents((event, p) => {
    if (event === 'message' && p.matchId === id) {
      setTyping(false);
      setMsgs((cur) => (cur.some((x) => x.id === p.id) ? cur : [...cur, p]));
      api(`/matches/${id}/messages`).then(setMsgs).catch(() => {}); // marks them read
    }
    if (event === 'message:update' && p.matchId === id) setMsgs((cur) => cur.map((x) => (x.id === p.id ? p : x)));
    if (event === 'typing' && p.matchId === id) {
      setTyping(true);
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
      await Share.share({ message: `I'm going on a date with ${o.name} from PerfectMatchup: ${m.body}${m.meta?.when ? `, ${m.meta.when}` : ''}. I'll check in with you after.` });
    } catch {
      toast('Sharing is not available here.');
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
  const waitingGame = msgs.find((m) => m.kind === 'game' && m.meta?.status === 'waiting');

  return (
    <Screen>
      <Row style={{ paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)', backgroundColor: 'rgba(30,8,20,0.9)' }}>
        <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))} />
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${o.name}'s profile`} onPress={() => router.push(`/profile/${o.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <RingAvatar uri={o.photos[0]} size={38} />
          <View style={{ flex: 1 }}>
            <Row gap={6}><T weight="800">{o.name}</T>{o.verified ? <Verified size={16} /> : null}</Row>
            <T size={13} mute numberOfLines={1}>
              {typing ? 'typing…' : match.expiresAt ? `${fmtLeft(new Date(match.expiresAt) - Date.now())} left to say hi` : o.compat != null ? `${o.compat}% match` : ''}
            </T>
          </View>
        </Pressable>
        <IconButton icon="videocam" label="Start a video date" onPress={() => Linking.openURL(match.videoUrl)} />
        <IconButton icon="shield-checkmark" label="Safety tools" onPress={() => setSheet('safety')} />
      </Row>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          data={msgs}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1, maxWidth: 720, width: '100%', alignSelf: 'center' }}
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
          renderItem={({ item }) => <Bubble m={item} mine={item.senderId === me.id} other={o} me={me} onPlan={respondPlan} onPlay={openGame} onSharePlan={sharePlan} />}
        />
        {msgs.length < 3 && ice.length ? (
          <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 8 }}>
            {ice.map((t) => <Chip key={t} label={t} small onPress={() => setText(t)} />)}
          </ScrollView>
        ) : null}
        <Row style={{ paddingHorizontal: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.line }} gap={4}>
          <IconButton icon="dice" label={waitingGame && waitingGame.senderId !== me.id ? 'Answer This or That' : 'Play This or That'} size={44} onPress={openGame} disabled={!!waitingGame && waitingGame.senderId === me.id} />
          <IconButton icon="calendar" label="Plan a date" size={44} onPress={openPlan} />
          <TextInput
            value={text}
            onChangeText={onType}
            onSubmitEditing={() => send()}
            placeholder={`Message ${o.name}`}
            placeholderTextColor={c.mute}
            returnKeyType="send"
            maxLength={2000}
            accessibilityLabel="Message"
            style={{ flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: c.line, backgroundColor: c.soft, color: c.ink, paddingHorizontal: 14, fontSize: 16, fontFamily: fonts.body }}
          />
          <IconButton icon="send" label="Send" color="#fff" bg={c.brand} size={44} iconSize={18} onPress={() => send()} disabled={!text.trim()} />
        </Row>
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
          ['videocam', 'Video date first', 'Meet face to face on video. Your number stays private.', () => Linking.openURL(match.videoUrl)],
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
      <Confirm visible={sheet === 'unmatch'} title={`Unmatch ${o.name}?`} body="The chat will close for both of you. This cannot be undone." confirm="Unmatch" danger onConfirm={unmatch} onCancel={() => setSheet(null)} />
    </Screen>
  );
}
