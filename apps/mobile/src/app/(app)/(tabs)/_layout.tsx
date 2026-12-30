import { Tabs } from 'expo-router/js-tabs';
import { TabBar } from '@/components/tab-bar';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" options={{ title: 'Hari ini' }} />
      <Tabs.Screen name="money" options={{ title: 'Uang' }} />
      <Tabs.Screen name="habits" options={{ title: 'Habit' }} />
      <Tabs.Screen name="settings" options={{ title: 'Pengaturan' }} />
    </Tabs>
  );
}
