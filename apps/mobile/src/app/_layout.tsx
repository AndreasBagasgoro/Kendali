import '../global.css';
import { RedHatDisplay_400Regular } from '@expo-google-fonts/red-hat-display/400Regular';
import { RedHatDisplay_600SemiBold } from '@expo-google-fonts/red-hat-display/600SemiBold';
import { RedHatDisplay_700Bold } from '@expo-google-fonts/red-hat-display/700Bold';
import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { restoreSession } from '@/lib/auth';
import { queryClient } from '@/lib/query-client';
import { useSession } from '@/stores/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const status = useSession((session) => session.status);
  const [hasFonts, fontError] = useFonts({
    RedHatDisplay_400Regular,
    RedHatDisplay_600SemiBold,
    RedHatDisplay_700Bold,
  });
  // Bila font gagal dimuat, aplikasi tetap terbuka dengan font bawaan ponsel.
  const isReady = status !== 'loading' && (hasFonts || fontError !== null);

  useEffect(() => {
    // Bila penyimpanan ponsel gagal dibaca, aplikasi tetap terbuka dengan pilihan coba lagi.
    restoreSession().catch(() => useSession.setState({ status: 'offline' }));
  }, []);

  useEffect(() => {
    if (isReady) SplashScreen.hideAsync();
  }, [isReady]);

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
      <StatusBar style="light" />
    </QueryClientProvider>
  );
}
