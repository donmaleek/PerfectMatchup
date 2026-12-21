import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../lib/api';
import { profileCache } from '../../lib/cache';
import { useSession } from '../../lib/session';
import { useTheme } from '../../lib/theme';
import { Button, Chip, Field, H, IconButton, Loading, Row, Sheet, T, Verified, toast } from '../../components/ui';

const REASONS = [['fake', 'Fake profile or scam'], ['harassment', 'Harassment or hate'], ['inappropriate', 'Inappropriate photos or messages'], ['underage', 'Might be under 18'], ['safety', 'I feel unsafe'], ['other', 'Something else']];

export default function ProfileView() {
  const { id } = useLocalSearchParams();
  const c = useTheme();
  const router = useRouter();
  const { setNewMatch, emit } = useSession();
  const [p, setP] = useState(profileCache.get(id) || null);
  const [err, setErr] = useState('');
  const [commentOn, setCommentOn] = useState(null);
  const [comment, setComment] = useState('');
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/profiles/${id}`).then(setP).catch((e) => setErr(e.message));
  }, [id]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const act = async (kind, promptIndex, text) => {
    setBusy(true);
    try {
      const res = await api('/swipes', { method: 'POST', body: { toId: p.id, kind, ...(promptIndex != null ? { promptIndex, comment: text || undefined } : {}) } });
      emit('swiped', p.id);
      close();
      if (res.match) setNewMatch(res.match);
      else if (kind !== 'pass') toast(text ? `Like sent to ${p.name} with your comment.` : `Liked ${p.name}. You'll match if they like you back.`);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
      setCommentOn(null);
      setComment('');
    }
  };

  const report = async (reason) => {
    try {
      await api('/reports', { method: 'POST', body: { userId: p.id, reason } });
      emit('swiped', p.id);
      setReporting(false);
      close();
      toast('Thanks for telling us. They can no longer see or contact you.');
    } catch (e) {
      toast(e.message);
    }
  };

  if (err) return <View style={{ flex: 1, backgroundColor: c.bg, padding: 24, justifyContent: 'center' }}><T center>{err}</T><Button title="Close" variant="soft" onPress={close} style={{ marginTop: 16 }} /></View>;
  if (!p) return <Loading />;
  const canAct = !p.matched && !p.swiped;

  const blocks = [];
  p.prompts.forEach((pr, i) => {
    blocks.push(
      <View key={`p${i}`} style={{ margin: 16, marginBottom: 0, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', padding: 20, paddingRight: canAct ? 64 : 20 }}>
        <T size={12} weight="700" color={c.spark} style={{ letterSpacing: 1.2 }}>{pr.q.toUpperCase()}</T>
        <T size={22} weight="800" style={{ marginTop: 6, lineHeight: 28 }}>{pr.a}</T>
        {canAct ? <IconButton icon="heart-outline" label="Like this answer and comment" bg={c.card} size={44} onPress={() => setCommentOn(i)} style={{ position: 'absolute', right: 10, bottom: 10 }} /> : null}
      </View>
    );
    if (p.photos[i + 1]) blocks.push(<Image key={`i${i}`} source={{ uri: p.photos[i + 1] }} style={{ margin: 16, marginBottom: 0, borderRadius: 24, aspectRatio: 4 / 5 }} />);
  });
  p.photos.slice(p.prompts.length + 1).forEach((u) => blocks.push(<Image key={u} source={{ uri: u }} style={{ margin: 16, marginBottom: 0, borderRadius: 24, aspectRatio: 4 / 5 }} />));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 120, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <View style={{ aspectRatio: 4 / 5, backgroundColor: c.soft }}>
          {p.photos[0] ? <Image source={{ uri: p.photos[0] }} style={{ width: '100%', height: '100%' }} /> : null}
          <LinearGradient colors={['transparent', c.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '35%' }} pointerEvents="none" />
          <SafeAreaView edges={['top']} style={{ position: 'absolute', top: 0, right: 0 }}>
            <IconButton icon="close" label="Close" color="#fff" bg="rgba(0,0,0,.45)" size={44} onPress={close} style={{ margin: 12 }} />
          </SafeAreaView>
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: -70 }}>
          <Row><H size={36} style={{ letterSpacing: -1 }}>{p.name}, {p.age}</H>{p.verified ? <Verified size={24} /> : null}</Row>
          <Row wrap style={{ marginTop: 6 }}>
            {p.compat != null ? <View style={{ backgroundColor: c.spark, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 4 }}><T size={13} weight="700" color={c.sparkInk}>✦ {p.compat}% match</T></View> : null}
            <T mute>{[p.job, p.distanceKm != null ? `${p.distanceKm} km away` : null].filter(Boolean).join(' · ')}</T>
          </Row>
          {p.bio ? <T style={{ marginTop: 10 }}>{p.bio}</T> : null}
          <Row wrap style={{ marginTop: 12 }}>{p.tags.map((t) => <Chip key={t} label={t} small />)}</Row>
          {p.openingMove ? (
            <View style={{ marginTop: 16, padding: 16, borderRadius: 22, backgroundColor: 'rgba(255,61,116,0.1)', borderWidth: 1, borderColor: 'rgba(255,77,128,0.35)' }}>
              <T size={12} weight="700" color={c.pink} style={{ letterSpacing: 1.2 }}>{p.name.toUpperCase()}'S OPENING MOVE</T>
              <T size={18} weight="800" style={{ marginTop: 4 }}>“{p.openingMove}”</T>
            </View>
          ) : null}
        </View>
        {blocks}
        {p.self ? null : <Button title={`Report or block ${p.name}`} variant="outline" small style={{ alignSelf: 'center', marginTop: 24 }} onPress={() => setReporting(true)} />}
      </ScrollView>

      {canAct ? (
        <SafeAreaView edges={['bottom']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
          <Row gap={16} style={{ padding: 10, margin: 10, borderRadius: 99, backgroundColor: 'rgba(30,8,20,0.94)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, elevation: 10 }}>
            <IconButton icon="close" label="Pass" color={c.mute} bg={c.card} size={60} onPress={() => act('pass')} disabled={busy} />
            <IconButton icon="star" label="Send a Spark" color="#C48A00" bg={c.card} onPress={() => act('spark')} disabled={busy} />
            <IconButton icon="heart" label="Like" color="#fff" bg={c.brand} size={60} onPress={() => act('like')} disabled={busy} />
          </Row>
        </SafeAreaView>
      ) : null}

      <Sheet visible={commentOn != null} onClose={() => setCommentOn(null)} title={`Like ${p.name}'s answer`}>
        {commentOn != null ? (
          <View style={{ backgroundColor: c.soft, borderRadius: 14, padding: 12, marginBottom: 12 }}>
            <T size={13} mute>{p.prompts[commentOn].q}</T>
            <T weight="700">{p.prompts[commentOn].a}</T>
          </View>
        ) : null}
        <Field value={comment} onChangeText={setComment} placeholder="Add a comment to stand out" multiline maxLength={300} />
        <Row style={{ justifyContent: 'flex-end' }}>
          <Button title="Cancel" variant="soft" onPress={() => setCommentOn(null)} />
          <Button title="Send like" icon="heart" loading={busy} onPress={() => act('like', commentOn, comment.trim())} />
        </Row>
      </Sheet>

      <Sheet visible={reporting} onClose={() => setReporting(false)} title={`Report ${p.name}`}>
        <T mute size={14} style={{ marginBottom: 10 }}>Reports are private. {p.name} is blocked straight away and will never know who reported them.</T>
        {REASONS.map(([k, l]) => <Button key={k} title={l} variant="soft" style={{ marginBottom: 8 }} onPress={() => report(k)} />)}
      </Sheet>
    </View>
  );
}
