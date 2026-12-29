import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSession } from '../stores/session';
import { getProfile, getSignInMethods } from './account';
import { restoreSession } from './auth';
import { queryClient } from './query-client';

const useIsSignedIn = () => useSession((session) => session.status === 'signedIn');

export const useProfile = () =>
  useQuery({ queryKey: ['profile'], queryFn: getProfile, enabled: useIsSignedIn() });

export const useSignInMethods = () =>
  useQuery({ queryKey: ['sign-in-methods'], queryFn: getSignInMethods, enabled: useIsSignedIn() });

/** Untuk tombol "Coba lagi": memulihkan sesi bila perlu, lalu memuat ulang data yang tampil. */
export function useRetry() {
  const [isRetrying, setRetrying] = useState(false);

  async function retry() {
    setRetrying(true);
    try {
      if (useSession.getState().status === 'offline') await restoreSession();
      else await queryClient.refetchQueries({ type: 'active' });
    } catch {
      // Penyimpanan ponsel gagal dibaca: layar tetap menawarkan coba lagi.
    } finally {
      setRetrying(false);
    }
  }
  return { isRetrying, retry };
}
