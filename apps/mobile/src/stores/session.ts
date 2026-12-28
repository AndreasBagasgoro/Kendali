import { create } from 'zustand';
import { queryClient } from '../lib/query-client';
import { secureSession } from '../lib/secure-session';

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn' | 'offline';

interface SessionState {
  status: SessionStatus;
  /** Hanya di memori; hilang saat aplikasi ditutup. */
  accessToken: string | null;
  signIn(tokens: { accessToken: string; refreshToken: string }): Promise<void>;
  signOut(): Promise<void>;
}

export const useSession = create<SessionState>((set) => ({
  status: 'loading',
  accessToken: null,

  async signIn({ accessToken, refreshToken }) {
    await secureSession.save(refreshToken);
    set({ status: 'signedIn', accessToken });
  },

  async signOut() {
    set({ status: 'signedOut', accessToken: null });
    // Data pengguna lama tidak boleh terlihat oleh pengguna berikutnya.
    queryClient.clear();
    await secureSession.clear();
  },
}));
