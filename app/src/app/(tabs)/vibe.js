import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { Ambient, Eyebrow, GRAD, RingAvatar, TAB_SPACE, Title } from '../../components/fancy';
import { Chip, Loading, Row, Screen, T, toast } from '../../components/ui';

const WEIGHTS = [[1, 'A little'], [10, 'Somewhat'], [50, 'Very']];

export default function Vibe() {
  const c = useTheme();
  const { me, setMe, meta } = useSession();
  const [top, setTop] = useState(null);
  const timer = useRef(null);

  const refreshTop = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => api('/picks').then((r) => setTop(r.picks.find((p) => p.compat != null) || null)).catch(() => {}), 500);
  }, []);
  useEffect(() => { refreshTop(); return () => clearTimeout(timer.current); }, [refreshTop]);

  if (!meta) return <Screen><Loading /></Screen>;
  const answers = new Map(me.answers.map((a) => [a.questionId, a]));
  const done = me.answers.length;

  const save = async (q, patch) => {
    const cur = answers.get(q.id);
    const next = { answer: cur?.answer ?? patch.answer, accepted: cur?.accepted ?? [], importance: cur?.importance ?? 10, ...patch };
    if (next.answer == null) return toast('Choose your own answer first.');
    if (!next.accepted.length) next.accepted = [next.answer];
    // Optimistic update so taps feel instant.
    setMe({ ...me, answers: [...me.answers.filter((a) => a.questionId !== q.id), { questionId: q.id, ...next }] });
    try {
      setMe(await api(`/answers/${q.id}`, { method: 'PUT', body: next }));
      refreshTop();
    } catch (e) {
      toast(e.message);
    }
  };

  const pct = Math.round((done / meta.questions.length) * 100);
  return (
    <Screen style={{ backgroundColor: 'transparent' }}>
      <Ambient />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: TAB_SPACE + 10, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
        <Title accent="vibe?" sub="Answer for yourself, pick what you'd accept, and say how much it matters. Every match % comes from here.">What's your</Title>

        <View style={st.hero}>
          <LinearGradient colors={['rgba(255,77,128,0.28)', 'rgba(122,13,44,0.18)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 26 }]} />
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <View>
              <Text style={st.big}>{pct}<Text style={{ fontSize: 26 }}>%</Text></Text>
              <Text style={st.bigSub}>{done} of {meta.questions.length} answered</Text>
            </View>
            <Text style={st.level}>{pct >= 100 ? 'Fully tuned ✦' : pct >= 50 ? 'Getting sharp' : 'Just warming up'}</Text>
          </View>
          <View style={st.track}><LinearGradient colors={['#FFC83D', '#FF4D80']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(4, pct)}%`, height: '100%', borderRadius: 6 }} /></View>
          {top ? (
            <View style={st.top}>
              <RingAvatar uri={top.photos[0]} size={46} />
              <View style={{ flex: 1 }}><Text style={st.topK}>Your top match right now</Text><Text style={st.topN}>{top.name}</Text></View>
              <Text style={st.topP}>{top.compat}%</Text>
            </View>
          ) : null}
        </View>

        <Eyebrow style={{ marginTop: 22, marginBottom: 0 }}>The questions</Eyebrow>
        {meta.questions.map((q) => {
          const a = answers.get(q.id);
          return (
            <View key={q.id} style={[st.q, a && st.qDone]}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                {a ? <LinearGradient colors={GRAD} style={st.num}><Text style={st.numT}>✓</Text></LinearGradient> : <View style={[st.num, st.numOff]}><Text style={[st.numT, { color: c.mute }]}>{meta.questions.indexOf(q) + 1}</Text></View>}
                <Text style={st.qT}>{q.text}</Text>
              </View>
              <T size={13} mute weight="700" style={{ marginTop: 10, marginBottom: 6 }}>Your answer</T>
              <Row wrap gap={6}>
                {q.options.map((o, i) => <Chip key={o} small label={o} selected={a?.answer === i} onPress={() => save(q, { answer: i, accepted: a ? (a.accepted.includes(i) ? a.accepted : [...a.accepted, i]) : [i] })} />)}
              </Row>
              {a ? (
                <>
                  <T size={13} mute weight="700" style={{ marginTop: 10, marginBottom: 6 }}>Answers you'll accept</T>
                  <Row wrap gap={6}>
                    {q.options.map((o, i) => {
                      const on = a.accepted.includes(i);
                      return <Chip key={o} small label={o} selected={on} onPress={() => (on && a.accepted.length === 1 ? toast('Accept at least one answer.') : save(q, { accepted: on ? a.accepted.filter((x) => x !== i) : [...a.accepted, i] }))} />;
                    })}
                  </Row>
                  <T size={13} mute weight="700" style={{ marginTop: 10, marginBottom: 6 }}>How much it matters</T>
                  <Row gap={6}>
                    {WEIGHTS.map(([w, l]) => <Chip key={w} small label={l} selected={a.importance === w} onPress={() => save(q, { importance: w })} style={{ flex: 1, alignItems: 'center' }} />)}
                  </Row>
                </>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { borderRadius: 26, padding: 18, borderWidth: 1, borderColor: 'rgba(255,77,128,0.35)', overflow: 'hidden' },
  big: { color: '#fff', fontFamily: fonts.displayHeavy, fontSize: 54, letterSpacing: -2, lineHeight: 58 },
  bigSub: { color: 'rgba(255,255,255,0.7)', fontFamily: fonts.medium, fontSize: 13 },
  level: { color: '#FFC83D', fontFamily: fonts.bold, fontSize: 13, marginBottom: 6 },
  track: { height: 10, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.1)', marginTop: 14, overflow: 'hidden' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, padding: 10, borderRadius: 20, backgroundColor: 'rgba(20,3,11,0.45)' },
  topK: { color: 'rgba(255,255,255,0.6)', fontFamily: fonts.medium, fontSize: 12.5 },
  topN: { color: '#fff', fontFamily: fonts.display, fontSize: 17 },
  topP: { color: '#FFC83D', fontFamily: fonts.displayHeavy, fontSize: 28, letterSpacing: -1 },
  q: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.09)', backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 22, padding: 16, marginTop: 12 },
  qDone: { borderColor: 'rgba(255,77,128,0.3)' },
  qT: { color: '#fff', fontFamily: fonts.display, fontSize: 17, lineHeight: 23, flex: 1, marginTop: 2 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numOff: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  numT: { color: '#fff', fontFamily: fonts.bold, fontSize: 13 },
});
