import '../global.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { restoreSession } from '@/lib/auth';
import { queryClient } from '@/lib/query-client';
import { useSession } from '@/stores/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const isLoading = useSession((session) => session.status === 'loading');

  useEffect(() => {
    // Bila penyimpanan ponsel gagal dibaca, aplikasi tetap terbuka dengan pilihan coba lagi.
    restoreSession().catch(() => useSession.setState({ status: 'offline' }));
  }, []);

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  if (isLoading) return null;

  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}
