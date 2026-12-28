import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LoginInput, RegisterInput } from '@kendali/shared-schema';
import { refreshSession, send } from './api';
import { secureSession } from './secure-session';
import { useSession } from '../stores/session';

const INSTALLED_KEY = 'kendali.installed';

interface AuthResult {
  user: { userId: string; email: string; name: string };
  accessToken: string;
  refreshToken: string;
}

async function authenticate(path: string, body: unknown): Promise<AuthResult['user']> {
  const { user, ...tokens } = await send<AuthResult>(path, { method: 'POST', body });
  await useSession.getState().signIn(tokens);
  return user;
}

export const login = (input: LoginInput) => authenticate('/auth/login', input);
export const register = (input: RegisterInput) => authenticate('/auth/register', input);
export const loginWithGoogle = (idToken: string) => authenticate('/auth/oauth/google', { idToken });

/** Dipanggil saat aplikasi dibuka dan saat pengguna menekan "Coba lagi". */
export async function restoreSession(): Promise<void> {
  // Keychain iOS tetap ada setelah aplikasi dihapus, sedangkan AsyncStorage tidak.
  if (!(await AsyncStorage.getItem(INSTALLED_KEY))) {
    await secureSession.clear();
    await AsyncStorage.setItem(INSTALLED_KEY, '1');
  }

  if ((await refreshSession()) === 'offline') {
    useSession.setState({ status: 'offline' });
  }
}

async function endSession(path: string): Promise<boolean> {
  const refreshToken = await secureSession.load();
  await useSession.getState().signOut();
  if (!refreshToken) return true;
  return send(path, { method: 'POST', body: { refreshToken } }).then(
    () => true,
    () => false,
  );
}

/**
 * Ponsel ini selalu keluar. Hasil `false` berarti server belum mengonfirmasi,
 * jadi sesi di server mungkin masih aktif.
 */
export const logout = () => endSession('/auth/logout');
export const logoutAll = () => endSession('/auth/logout-all');
