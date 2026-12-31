import { Stack } from 'expo-router';
import { useDayChange } from '@/lib/queries';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  useDayChange();
  return <Stack screenOptions={{ headerShown: false }} />;
}
