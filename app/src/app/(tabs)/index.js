import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../lib/api';
import { remember } from '../../lib/cache';
import { useEvents, useSession } from '../../lib/session';
import { fonts, useTheme } from '../../lib/theme';
import { useScreen } from '../../lib/screen';
import { Ambient, GRAD, Squeeze, TAB_SPACE, Wordmark, shadow } from '../../components/fancy';
import SwipeCard from '../../components/SwipeCard';
import { Button, Empty, Loading, Row, Screen, T, fmtLeft, toast, useTick } from '../../components/ui';

function Round({ icon, label, onPress, size = 54, color, disabled, glow }) {
  return (
  <Squeeze onPress={onPress} label={label} disabled={disabled} style={[{ width: size, height: size, borderRadius: size / 2 }, glow ? shadow('rgba(255,61,116,0.6)', 10, 30) : null]}>
    {glow ? (
      <LinearGradient colors={GRAD} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[st.round, { borderRadius: size / 2 }]}>
        <Ionicons name={icon} size={size * 0.46} color="#fff" />
      </LinearGradient>
    ) : (
      <View style={[st.round, st.glass, { borderRadius: size / 2 }]}><Ionicons name={icon} size={size * 0.44} color={color} /></View>
    )}
  </Squeeze>
  );
}

export default function Discover() {
  const c = useTheme();
  const router = useRouter();
  const { me, setMe, setNewMatch, meta } = useSession();
  const { width: screenW } = useScreen();
  const [cards, setCards] = useState(null);
  const [canRewind, setCanRewind] = useState(false);
  const topRef = useRef(null);
  const busy = useRef(false);
  useTick(1000);

  const load = useCallback(async () => {
    try {
      const list = remember(await api('/discover'));
      setCards((cur) => {
        const seen = new Set((cur || []).map((x) => x.id));
        return [...(cur || []), ...list.filter((x) => !seen.has(x.id))];
      });
    } catch (e) {
      toast(e.message);
      setCards((cur) => cur || []);
    }
  }, []);

  // Ask for approximate location once, so distance filtering works.
  useEffect(() => {
    (async () => {
      if (me.lat != null) return;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const pos = (await Location.getLastKnownPositionAsync()) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
        if (pos) setMe(await api('/me', { method: 'PATCH', body: { lat: pos.coords.latitude, lng: pos.coords.longitude } }));
      } catch {}
    })();
  }, [me.lat, setMe]);

  useEffect(() => {
    setCards(null);
    load();
  }, [load, me.mode, me.maxDistanceKm, me.ageMin, me.ageMax, me.interestedIn?.join()]);

  // A profile opened from the card can be liked or passed there; drop it from the deck.
  useEvents((event, id) => {
    if (event === 'swiped') {
      setCards((cur) => cur?.filter((x) => x.id !== id));
      setCanRewind(true);
    }
  });

  const decide = async (kind) => {
    const card = cards?.[0];
    if (!card || busy.current) return;
    busy.current = true;
    setCards((cur) => cur.slice(1));
    try {
      const res = await api('/swipes', { method: 'POST', body: { toId: card.id, kind } });
      setCanRewind(true);
      if (res.match) setNewMatch(res.match);
      else if (kind === 'spark') toast(`Spark sent. ${card.name} will see you first.`);
    } catch (e) {
      toast(e.message);
      if (e.status !== 409) setCards((cur) => [card, ...cur]);
    } finally {
      busy.current = false;
    }
    if ((cards?.length || 0) <= 4) load();
  };

  const rewind = async () => {
    try {
      const p = await api('/swipes/rewind', { method: 'POST' });
      remember([p]);
      setCards((cur) => [p, ...(cur || []).filter((x) => x.id !== p.id)]);
      setCanRewind(false);
      toast(`Brought back ${p.name}`);
    } catch (e) {
      toast(e.message);
      setCanRewind(false);
    }
  };

  const boost = async () => {
    try {
      setMe(await api('/me/boost', { method: 'POST' }));
      toast(`Boost on: you are a top profile nearby for ${meta?.limits?.boostMinutes || 30} minutes.`);
    } catch (e) {
      toast(e.message);
    }
  };

  const narrow = screenW < 380;
  const boostLeft = me.boostedUntil ? new Date(me.boostedUntil).getTime() - Date.now() : 0;
  const header = (
    <Row style={{ justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10 }}>
      <Wordmark size={narrow ? 16 : 19} />
      {boostLeft > 0 ? (
        <View style={[st.pill, { backgroundColor: 'rgba(255,200,61,0.16)', borderColor: 'rgba(255,200,61,0.45)' }]}>
          <Ionicons name="flash" size={13} color={c.spark} />
          <Text style={[st.pillT, { color: c.spark }]}>Boosted {fmtLeft(boostLeft)}</Text>
        </View>
      ) : (
        <Squeeze onPress={() => router.push('/profile')} label="Change mode and filters" style={st.pill}>
          <Ionicons name={me.mode === 'friends' ? 'people' : 'heart'} size={13} color={c.pink} />
          <Text style={st.pillT}>{me.mode === 'friends' ? 'Friends' : 'Dating'}</Text>
          <Ionicons name="options-outline" size={14} color={c.mute} />
        </Squeeze>
      )}
    </Row>
  );

  if (!me.photos?.length) {
    return (
      <Screen>
        {header}
        <Empty icon="camera" title="Add a photo to start" body="People need to see you before they can match with you. Add at least one photo and a prompt.">
          <Button title="Set up my profile" onPress={() => router.push('/edit-profile')} />
        </Empty>
      </Screen>
    );
  }
  if (!cards) return <Screen>{header}<Loading /></Screen>;

  return (
    <Screen style={{ backgroundColor: 'transparent' }}>
      <Ambient photo={cards[0]?.photos?.[0]} />
      {header}
      {cards.length ? (
        <>
          <View style={{ flex: 1, marginHorizontal: 12, marginTop: 2, width: '100%', maxWidth: 460, maxHeight: 700, alignSelf: 'center', paddingHorizontal: 12 }}>
            {cards.slice(0, 2).reverse().map((p, i, arr) => (
              <SwipeCard
                key={p.id}
                ref={i === arr.length - 1 ? topRef : undefined}
                profile={p}
                top={i === arr.length - 1}
                onSwipe={decide}
                onInfo={() => router.push(`/profile/${p.id}`)}
              />
            ))}
          </View>
          <Row gap={narrow ? 8 : 12} style={{ justifyContent: 'center', alignItems: 'center', height: 92, marginBottom: TAB_SPACE - 10 }}>
            <Round icon="arrow-undo" label="Rewind last swipe" color={c.spark} size={narrow ? 42 : 46} onPress={rewind} disabled={!canRewind} />
            <Round icon="close" label="Pass" color="#FF6B7D" size={narrow ? 56 : 62} onPress={() => topRef.current?.fling('pass')} />
            <Round icon="star" label="Send a Spark" color={c.spark} size={narrow ? 46 : 50} onPress={() => topRef.current?.fling('spark')} />
            <Round icon="heart" label="Like" size={narrow ? 62 : 68} glow onPress={() => topRef.current?.fling('like')} />
            <Round icon="flash" label="Boost my profile" color="#B98CFF" size={narrow ? 42 : 46} onPress={boost} />
          </Row>
        </>
      ) : (
        <View style={{ flex: 1, paddingBottom: TAB_SPACE }}>
          <Empty icon="sparkles" title="You have seen everyone for now" body="New people join every day. Widen your distance or age range, or check today's picks.">
            <Button title="See today's picks" onPress={() => router.push('/picks')} />
            <Button title="Change my filters" variant="soft" onPress={() => router.push('/profile')} />
            <Button title="Refresh" variant="outline" small onPress={() => { setCards(null); load(); }} />
          </Empty>
        </View>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  pillT: { color: '#fff', fontFamily: fonts.bold, fontSize: 13 },
  round: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  glass: { backgroundColor: 'rgba(30,8,20,0.78)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
});
