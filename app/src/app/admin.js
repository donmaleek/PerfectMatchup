import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { Button, Field, H, IconButton, Loading, Row, Screen, T, toast } from '../components/ui';

/** Search members by name or email and pick one. */
function PersonPicker({ label, value, onPick }) {
  const c = useTheme();
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  useEffect(() => {
    if (q.trim().length < 2) { setList([]); return; }
    const t = setTimeout(() => api(`/admin/people?q=${encodeURIComponent(q.trim())}`).then(setList).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);
  if (value) {
    return (
      <Row style={{ borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 8, marginBottom: 10 }}>
        {value.photos[0] ? <Image source={{ uri: value.photos[0] }} style={{ width: 40, height: 40, borderRadius: 20 }} /> : null}
        <View style={{ flex: 1 }}><T weight="800">{value.name}, {value.age}</T><T size={12} mute>{value.email} · {value.plan}{value.verified === 'verified' ? ' · verified' : ''}</T></View>
        <Button title="Change" small variant="soft" onPress={() => onPick(null)} />
      </Row>
    );
  }
  return (
    <View>
      <Field label={label} value={q} onChangeText={setQ} placeholder="Name or email" />
      {list.map((u) => (
        <Row key={u.id} style={{ paddingVertical: 6 }}>
          <T style={{ flex: 1 }}>{u.name}, {u.age} <T size={12} mute>{u.email} · {u.plan}</T></T>
          <Button title="Pick" small onPress={() => { onPick(u); setQ(''); }} />
        </Row>
      ))}
    </View>
  );
}

function BlackOpsDesk({ card }) {
  const c = useTheme();
  const [d, setD] = useState(null);
  const [notes, setNotes] = useState({});
  const [a, setA] = useState(null);
  const [b, setB] = useState(null);
  const [noteA, setNoteA] = useState('');
  const [noteB, setNoteB] = useState('');
  const load = useCallback(() => api('/admin/blackops').then(setD).catch((e) => toast(e.message)), []);
  useEffect(() => { load(); }, [load]);
  const decide = async (id, approve) => {
    try { await api(`/admin/blackops/${id}/decide`, { method: 'POST', body: { approve, note: notes[id] || '' } }); toast(approve ? 'Approved' : 'Declined'); load(); } catch (e) { toast(e.message); }
  };
  const introduce = async () => {
    try {
      await api('/admin/intros', { method: 'POST', body: { aId: a.id, bId: b.id, noteA, noteB } });
      toast(`Introduced ${a.name} and ${b.name}`); setA(null); setB(null); setNoteA(''); setNoteB(''); load();
    } catch (e) { toast(e.message); }
  };
  if (!d) return null;
  const pending = d.applications.filter((x) => x.status === 'pending');
  return (
    <View>
      <H size={19} style={{ marginTop: 22 }}>Black Ops applications</H>
      {pending.length ? pending.map((x) => (
        <View key={x.id} style={card}>
          <T weight="800">{x.user.name}, {x.user.age} · {x.user.email}</T>
          <T size={13} mute>Call {x.contact}{x.callTime ? ` · ${x.callTime}` : ''} · applied {new Date(x.createdAt).toLocaleDateString()}</T>
          <T style={{ marginTop: 8 }}><T weight="800">About: </T>{x.about}</T>
          <T style={{ marginTop: 4 }}><T weight="800">Hopes to meet: </T>{x.lookingFor}</T>
          {x.discretion ? <T style={{ marginTop: 4 }}><T weight="800">Discretion: </T>{x.discretion}</T> : null}
          <Field label="Note to them (shown in the app)" value={notes[x.id] || ''} onChangeText={(v) => setNotes((n) => ({ ...n, [x.id]: v }))} placeholder="Lovely to speak with you…" style={{ marginTop: 10 }} />
          <Row>
            <Button title="Approve" small onPress={() => decide(x.id, true)} />
            <Button title="Decline" small variant="soft" onPress={() => decide(x.id, false)} />
          </Row>
        </View>
      )) : <T mute style={{ marginTop: 6 }}>No applications waiting.</T>}

      <H size={19} style={{ marginTop: 22 }}>Black Ops members</H>
      {d.members.length ? d.members.map((u) => (
        <Row key={u.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <T style={{ flex: 1 }} weight="700">{u.name}, {u.age} <T size={12} mute>until {new Date(u.planUntil).toLocaleDateString()}</T></T>
          <T size={13} color={u.introsThisWeek >= 3 ? c.brand : c.danger} weight="800">{u.introsThisWeek}/3 this week</T>
        </Row>
      )) : <T mute style={{ marginTop: 6 }}>No active members yet.</T>}

      <H size={19} style={{ marginTop: 22 }}>New introduction</H>
      <T size={13} mute style={{ marginBottom: 10 }}>Double opt-in: each sees a blurred photo and your note, and they match only if both say yes.</T>
      <View style={card}>
        <PersonPicker label="First person" value={a} onPick={setA} />
        {a ? <Field label={`Note to ${a.name} about the other person`} value={noteA} onChangeText={setNoteA} multiline placeholder="Why you think they would get on" /> : null}
        <PersonPicker label="Second person" value={b} onPick={setB} />
        {b ? <Field label={`Note to ${b.name} about ${a ? a.name : 'the first person'}`} value={noteB} onChangeText={setNoteB} multiline placeholder="Why you think they would get on" /> : null}
        <Button title="Send introduction" icon="people" disabled={!a || !b || noteA.trim().length < 10 || noteB.trim().length < 10} onPress={introduce} />
      </View>
    </View>
  );
}

export default function Admin() {
  const c = useTheme();
  const router = useRouter();
  const { me } = useSession();
  const [stats, setStats] = useState(null);
  const [ver, setVer] = useState([]);
  const [reports, setReports] = useState([]);

  const load = useCallback(async () => {
    try {
      const [s, v, r] = await Promise.all([api('/admin/stats'), api('/admin/verifications'), api('/admin/reports')]);
      setStats(s); setVer(v); setReports(r);
    } catch (e) { toast(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (path, body, msg) => {
    try { await api(path, { method: 'POST', body }); toast(msg); load(); } catch (e) { toast(e.message); }
  };

  if (!me.isAdmin) return <Screen><T center style={{ marginTop: 40 }}>Admins only.</T></Screen>;
  if (!stats) return <Screen><Loading /></Screen>;
  const card = { borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 12, marginTop: 10 };

  return (
    <Screen>
      <Row style={{ paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
        <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />
        <H size={19} style={{ flex: 1 }}>Admin</H>
        <IconButton icon="refresh" label="Refresh" onPress={load} />
      </Row>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, maxWidth: 900, width: '100%', alignSelf: 'center' }}>
        <Row wrap gap={10}>
          {[['Members', stats.users], ['Active today', stats.activeToday], ['Matches', stats.matches], ['Messages today', stats.messagesToday], ['Open reports', stats.openReports], ['To verify', stats.pendingVerifications]].map(([l, v]) => (
            <View key={l} style={{ backgroundColor: c.soft, borderRadius: 14, padding: 12, minWidth: 130, flexGrow: 1 }}>
              <T size={13} mute>{l}</T><H size={26} color={c.brand}>{v}</H>
            </View>
          ))}
        </Row>

        <BlackOpsDesk card={card} />

        <H size={19} style={{ marginTop: 22 }}>Verification queue</H>
        {ver.length ? ver.map((u) => (
          <View key={u.id} style={card}>
            <T weight="800">{u.name}, {u.age} · {u.email}</T>
            <T size={13} mute>Does the selfie show the same person as the profile photos?</T>
            <ScrollView horizontal contentContainerStyle={{ gap: 8, marginVertical: 10 }}>
              {u.selfie ? <View><Image source={{ uri: u.selfie }} style={{ width: 120, height: 150, borderRadius: 10, borderWidth: 3, borderColor: c.brand }} /><T size={12} center>Selfie</T></View> : null}
              {u.photos.map((p) => <Image key={p} source={{ uri: p }} style={{ width: 120, height: 150, borderRadius: 10 }} />)}
            </ScrollView>
            <Row>
              <Button title="Approve" small onPress={() => act(`/admin/users/${u.id}/verify`, { approve: true }, 'Approved')} />
              <Button title="Reject" small variant="soft" onPress={() => act(`/admin/users/${u.id}/verify`, { approve: false }, 'Rejected')} />
            </Row>
          </View>
        )) : <T mute style={{ marginTop: 6 }}>Nothing waiting.</T>}

        <H size={19} style={{ marginTop: 22 }}>Open reports</H>
        {reports.length ? reports.map((r) => (
          <View key={r.id} style={card}>
            <T weight="800">{r.reported.name} · {r.reason}{r.reported.totalReports > 1 ? ` · ${r.reported.totalReports} reports in total` : ''}</T>
            <T size={13} mute>Reported by {r.reporter.name} on {new Date(r.createdAt).toLocaleString()}</T>
            {r.details ? <T style={{ marginTop: 6 }}>{r.details}</T> : null}
            <ScrollView horizontal contentContainerStyle={{ gap: 8, marginVertical: 10 }}>
              {r.reported.photos.map((p) => <Image key={p} source={{ uri: p }} style={{ width: 90, height: 112, borderRadius: 10 }} />)}
            </ScrollView>
            <Row wrap>
              <Button title="Resolve" small variant="soft" onPress={() => act(`/admin/reports/${r.id}/resolve`, undefined, 'Resolved')} />
              {r.reported.banned
                ? <Button title="Unban" small variant="outline" onPress={() => act(`/admin/users/${r.reported.id}/ban`, { banned: false }, 'Unbanned')} />
                : <Button title="Ban user" small variant="danger" onPress={() => act(`/admin/users/${r.reported.id}/ban`, { banned: true }, 'Banned')} />}
            </Row>
          </View>
        )) : <T mute style={{ marginTop: 6 }}>No open reports.</T>}
      </ScrollView>
    </Screen>
  );
}
