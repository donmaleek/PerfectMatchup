import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useFonts, Sora_700Bold, Sora_800ExtraBold } from '@expo-google-fonts/sora';
import { DMSans_400Regular, DMSans_500Medium, DMSans_700Bold } from '@expo-google-fonts/dm-sans';
import { SessionProvider, useSession } from '../lib/session';
import { useTheme } from '../lib/theme';
import { Loading, ToastHost } from '../components/ui';
import MatchOverlay from '../components/MatchOverlay';
import { takeNext } from '../lib/handoff';
import { UpgradeHost } from '../components/Upgrade';
import CallScreen from '../components/CallScreen';
import { CallProvider } from '../lib/calls';

function useNotificationTaps() {
  const router = useRouter();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (r) => {
      const data = r?.notification?.request?.content?.data || {};
      if (data.matchId) router.push(`/chat/${data.matchId}`);
      else if (data.screen === 'membership') router.push('/membership');
      else if (data.screen === 'intros') router.push('/intros');
    };
    const last = Notifications.getLastNotificationResponse?.();
    if (last) open(last);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);
}

function Root() {
  const { ready, me } = useSession();
  const c = useTheme();
  useNotificationTaps();
  const router = useRouter();
  const signedIn = !!me;
  // Arrived from the website with somewhere to go (e.g. a plan to look at): go there once signed in.
  useEffect(() => {
    if (!ready || !signedIn) return;
    const next = takeNext();
    if (next) setTimeout(() => router.replace(next), 0);
  }, [ready, signedIn, router]);
  if (!ready) return <Loading />;
  const app = (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="chat/[id]" />
          <Stack.Screen name="profile/[id]" options={{ presentation: 'modal' }} />
          <Stack.Screen name="edit-profile" />
          <Stack.Screen name="admin" />
          <Stack.Screen name="membership" />
          <Stack.Screen name="black-ops" />
          <Stack.Screen name="intros" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
      {signedIn ? <MatchOverlay /> : null}
      {signedIn ? <UpgradeHost /> : null}
      {signedIn ? <CallScreen /> : null}
      <ToastHost />
    </View>
  );
  // Calls live above every screen, so someone can ring you wherever you are in the app.
  return signedIn ? <CallProvider key={me.id}>{app}</CallProvider> : app;
}

export default function Layout() {
  const [loaded, error] = useFonts({ Sora_700Bold, Sora_800ExtraBold, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold });
  if (!loaded && !error) return null; // the native splash screen stays up meanwhile
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
