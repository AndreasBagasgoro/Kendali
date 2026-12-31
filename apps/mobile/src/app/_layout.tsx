import '../global.css';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { WakingNotice, WakingScreen } from '@/components/waking-notice';
import { restoreSession } from '@/lib/auth';
import { queryClient } from '@/lib/query-client';
import { useIsWaking } from '@/lib/wake-server';
import { useSession } from '@/stores/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const status = useSession((session) => session.status);
  const [hasFonts, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });
  // Bila font gagal dimuat, aplikasi tetap terbuka dengan font bawaan ponsel.
  const canDraw = hasFonts || fontError !== null;
  const isReady = canDraw && status !== 'loading';
  const isWaking = useIsWaking() && canDraw && status === 'loading';

  useEffect(() => {
    // Bila penyimpanan ponsel gagal dibaca, aplikasi tetap terbuka dengan pilihan coba lagi.
    restoreSession().catch(() => useSession.setState({ status: 'offline' }));
  }, []);

  useEffect(() => {
    // Membuka aplikasi lagi memuat ulang data yang sedang tampil.
    const app = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => {
      app.remove();
      focusManager.setFocused(undefined);
    };
  }, []);

  useEffect(() => {
    if (isReady || isWaking) SplashScreen.hideAsync();
  }, [isReady, isWaking]);

  if (isWaking) return <WakingScreen />;
  if (!isReady) return null;

  const isSignedOut = status === 'signedOut';
  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!isSignedOut}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={isSignedOut}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
      </Stack>
      <WakingNotice />
      <StatusBar style="light" />
    </QueryClientProvider>
  );
}
