import { Tabs } from 'expo-router';
import { useSession } from '../../lib/session';
import { useTheme } from '../../lib/theme';
import { TabBar } from '../../components/fancy';

export default function TabsLayout() {
  const c = useTheme();
  const { unread } = useSession();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} unread={unread} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Discover' }} />
      <Tabs.Screen name="picks" options={{ title: 'Picks' }} />
      <Tabs.Screen name="chats" options={{ title: 'Chats' }} />
      <Tabs.Screen name="vibe" options={{ title: 'Vibe' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
