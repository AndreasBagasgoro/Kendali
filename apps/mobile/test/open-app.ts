import AsyncStorage from '@react-native-async-storage/async-storage';
import { userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { useSession } from '../src/stores/session';
import { fakeApi, ok } from './fake-api';

export const profile = {
  userId: '1',
  email: 'budi@contoh.com',
  name: 'Budi',
  avatarUrl: null,
  currency: 'IDR',
  timezone: 'Asia/Jakarta',
};
export const tokens = { accessToken: 'akses', refreshToken: 'refresh-2' };
export const signedIn = () => ok({ user: profile, ...tokens });
const home = {
  'POST /auth/refresh': () => ok(tokens),
  'GET /users/me': () => ok(profile),
  'GET /users/me/identities': () => ok(['password']),
};

export type Routes = Parameters<typeof fakeApi>[0];

/** Membuka aplikasi seperti pengguna: dari layar pembuka, dengan atau tanpa sesi tersimpan. */
export async function openApp(routes: Routes = {}, { session = false, url = '/' } = {}) {
  if (session) await secureSession.save('refresh-1');
  // Objek yang sama, supaya rute yang diubah atau ditambah setelah dibuka ikut berlaku.
  const server = fakeApi(Object.assign(routes, { ...home, ...routes }));
  const app = await renderRouter('./src/app', { initialUrl: url });
  await waitFor(() => expect(useSession.getState().status).not.toBe('loading'));
  return { server, app };
}

export const press = (name: string | RegExp) =>
  userEvent.press(screen.getByRole('button', { name }));
export const type = (label: string, text: string) => userEvent.type(screen.getByLabelText(label), text);

/** Setiap tes dimulai dari aplikasi yang baru dipasang ulang, tanpa sesi. */
export async function resetApp() {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('kendali.installed', '1');
  await secureSession.clear();
  queryClient.clear();
  useSession.setState({ status: 'loading', accessToken: null });
}
