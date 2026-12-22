import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { api, upload } from '../lib/api';
import { useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { Button, Chip, Field, H, IconButton, Row, Screen, Sheet, T, toast } from '../components/ui';

export default function EditProfile() {
  const c = useTheme();
  const router = useRouter();
  const { me, setMe, meta } = useSession();
  const [f, setF] = useState({
    name: me.name, job: me.job, bio: me.bio, openingMove: me.openingMove,
    tags: me.tags.join(', '),
    prompts: [0, 1, 2].map((i) => me.prompts[i] || { q: '', a: '' }),
  });
  const [uploading, setUploading] = useState(false);
  const [choosing, setChoosing] = useState(null); // prompt slot index
  const [saving, setSaving] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const setPrompt = (i, patch) => setF((x) => ({ ...x, prompts: x.prompts.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const max = meta?.limits?.maxPhotos || 6;

  const addPhoto = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return toast('Photo access is needed to add pictures.');
      }
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 0.85 });
      if (res.canceled) return;
      setUploading(true);
      setMe(await upload('/me/photos', 'photo', res.assets[0]));
    } catch (e) {
      toast(e.message);
    } finally {
      setUploading(false);
    }
  };
  const removePhoto = async (id) => {
    if (me.photos.length === 1) return toast('Keep at least one photo. Add another first.');
    try { setMe(await api(`/me/photos/${id}`, { method: 'DELETE' })); } catch (e) { toast(e.message); }
  };
  const makeMain = async (id) => {
    const ids = [id, ...me.photos.map((p) => p.id).filter((x) => x !== id)];
    try { setMe(await api('/me/photos/order', { method: 'PUT', body: { ids } })); } catch (e) { toast(e.message); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = {
        name: f.name.trim(), job: f.job.trim(), bio: f.bio.trim(), openingMove: f.openingMove.trim(),
        tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
        prompts: f.prompts.filter((p) => p.q && p.a.trim()).map((p) => ({ q: p.q, a: p.a.trim() })),
      };
      setMe(await api('/me', { method: 'PATCH', body }));
      toast('Profile saved');
      router.canGoBack() ? router.back() : router.replace('/');
    } catch (e) {
      toast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const usedQs = f.prompts.map((p) => p.q);

  return (
    <Screen>
      <Row style={{ paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <IconButton icon="chevron-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <H size={19} style={{ flex: 1 }}>Edit profile</H>
        <Button title="Save" small loading={saving} onPress={save} style={{ marginRight: 8 }} />
      </Row>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, maxWidth: 720, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <H size={19}>Photos</H>
          <T size={13} mute style={{ marginBottom: 10 }}>Add up to {max}. Tap a photo to make it your main one. Clear, recent photos of you get the most matches.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {me.photos.map((p, i) => (
              <View key={p.id} style={{ width: '31%', aspectRatio: 4 / 5, borderRadius: 14, overflow: 'hidden', backgroundColor: c.soft }}>
                <Pressable accessibilityRole="button" accessibilityLabel={i === 0 ? 'Main photo' : 'Make this your main photo'} onPress={() => i && makeMain(p.id)} style={{ width: '100%', height: '100%' }}>
                  <Image source={{ uri: p.url }} style={{ width: '100%', height: '100%' }} />
                  {i === 0 ? <View style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: c.brand, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}><T size={12} color="#fff" weight="800">Main</T></View> : null}
                </Pressable>
                <IconButton icon="close" label="Remove photo" color="#fff" bg="rgba(0,0,0,.55)" size={30} onPress={() => removePhoto(p.id)} style={{ position: 'absolute', top: 6, right: 6 }} />
              </View>
            ))}
            {me.photos.length < max ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhoto} disabled={uploading} style={{ width: '31%', aspectRatio: 4 / 5, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
                {uploading ? <ActivityIndicator color={c.brand} /> : <Ionicons name="add" size={34} color={c.brand} />}
              </Pressable>
            ) : null}
          </View>

          <H size={19} style={{ marginTop: 24, marginBottom: 10 }}>About you</H>
          <Field label="First name" value={f.name} onChangeText={set('name')} maxLength={40} />
          <Field label="Job" value={f.job} onChangeText={set('job')} maxLength={60} placeholder="What do you do?" />
          <Field label="Bio" value={f.bio} onChangeText={set('bio')} multiline maxLength={500} placeholder="A few lines about you" />
          <Field label="Interests (comma separated)" value={f.tags} onChangeText={set('tags')} placeholder="Hiking, Jazz, Cooking" />

          <H size={19} style={{ marginTop: 10 }}>Prompts</H>
          <T size={13} mute style={{ marginBottom: 10 }}>People can like a specific answer and comment on it. Answer up to three.</T>
          {f.prompts.map((p, i) => (
            <View key={i} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 12, marginBottom: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => setChoosing(i)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
                <T weight="700" color={p.q ? c.ink : c.brand}>{p.q || 'Choose a prompt'}</T>
                <Ionicons name="chevron-down" size={18} color={c.mute} />
              </Pressable>
              {p.q ? <Field value={p.a} onChangeText={(a) => setPrompt(i, { a })} multiline maxLength={200} placeholder="Your answer" style={{ minHeight: 70 }} /> : null}
            </View>
          ))}

          <H size={19} style={{ marginTop: 10 }}>Your opening move</H>
          <T size={13} mute style={{ marginBottom: 10 }}>New matches answer this question to start the chat, so nobody is stuck on "hey".</T>
          <Field value={f.openingMove} onChangeText={set('openingMove')} maxLength={140} placeholder="What would your perfect Saturday look like?" />
          <Button title="Save profile" loading={saving} onPress={save} style={{ marginTop: 8 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      <Sheet visible={choosing != null} onClose={() => setChoosing(null)} title="Choose a prompt">
        <ScrollView style={{ maxHeight: 420 }}>
          <Row wrap>
            {(meta?.prompts || []).filter((q) => !usedQs.includes(q) || f.prompts[choosing]?.q === q).map((q) => (
              <Chip key={q} label={q} selected={f.prompts[choosing]?.q === q} onPress={() => { setPrompt(choosing, { q }); setChoosing(null); }} />
            ))}
          </Row>
          {f.prompts[choosing]?.q ? <Button title="Remove this prompt" variant="outline" small style={{ marginTop: 14, alignSelf: 'flex-start' }} onPress={() => { setPrompt(choosing, { q: '', a: '' }); setChoosing(null); }} /> : null}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}
