import AsyncStorage from '@react-native-async-storage/async-storage';
import * as auth from '../src/lib/auth';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { useSession } from '../src/stores/session';
import { fail, fakeApi, offline, ok } from './fake-api';

const session = {
  user: { userId: 'u1', email: 'budi@contoh.com', name: 'Budi' },
  accessToken: 'akses',
  refreshToken: 'refresh-1',
};

beforeEach(async () => {
  await AsyncStorage.clear();
  await secureSession.clear();
  queryClient.clear();
  useSession.setState({ status: 'loading', accessToken: null });
});

const signedInDevice = async () => {
  await AsyncStorage.setItem('kendali.installed', '1');
  await secureSession.save('refresh-1');
};

describe('masuk', () => {
  test('login menyimpan refresh token di Keychain dan access token di memori', async () => {
    fakeApi({ 'POST /auth/login': () => ok(session) });
    await auth.login({ email: 'budi@contoh.com', password: 'rahasia123' });

    expect(await secureSession.load()).toBe('refresh-1');
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', accessToken: 'akses' });
  });

  test('daftar dan Google memakai alamat API yang benar', async () => {
    const server = fakeApi({
      'POST /auth/register': () => ok(session),
      'POST /auth/oauth/google': (body) => {
        expect(body).toEqual({ idToken: 'token-google' });
        return ok(session);
      },
    });
    await auth.register({ name: 'Budi', email: 'budi@contoh.com', password: 'rahasia123' });
    await auth.loginWithGoogle('token-google');
    expect(server.calls).toEqual(['POST /auth/register', 'POST /auth/oauth/google']);
  });

  test('login gagal meneruskan pesan API dan tidak mencoba refresh', async () => {
    const server = fakeApi({
      'POST /auth/login': () => fail(401, 'INVALID_CREDENTIALS', 'Email atau password salah'),
    });
    await expect(auth.login({ email: 'budi@contoh.com', password: 'x' })).rejects.toThrow(
      'Email atau password salah',
    );
    expect(server.calls).toHaveLength(1);
    expect(await secureSession.load()).toBeNull();
  });
});

describe('membuka aplikasi', () => {
  test('sesi tersimpan dipulihkan', async () => {
    await signedInDevice();
    fakeApi({ 'POST /auth/refresh': () => ok({ accessToken: 'baru', refreshToken: 'refresh-2' }) });
    await auth.restoreSession();
    expect(useSession.getState()).toMatchObject({ status: 'signedIn', accessToken: 'baru' });
  });

  test('tanpa sesi tidak memanggil API', async () => {
    const server = fakeApi({});
    await auth.restoreSession();
    expect(useSession.getState().status).toBe('signedOut');
    expect(server.calls).toEqual([]);
  });

  test('peluncuran pertama setelah pemasangan membersihkan sesi lama', async () => {
    await secureSession.save('sisa-pemasangan-lama');
    const server = fakeApi({});
    await auth.restoreSession();
    expect(await secureSession.load()).toBeNull();
    expect(useSession.getState().status).toBe('signedOut');
    expect(server.calls).toEqual([]);
  });

  test('tanpa internet sesi tetap ada, lalu bisa dicoba lagi', async () => {
    await signedInDevice();
    fakeApi({ 'POST /auth/refresh': offline });
    await auth.restoreSession();
    expect(useSession.getState().status).toBe('offline');
    expect(await secureSession.load()).toBe('refresh-1');

    fakeApi({ 'POST /auth/refresh': () => ok({ accessToken: 'baru', refreshToken: 'refresh-2' }) });
    await auth.restoreSession();
    expect(useSession.getState().status).toBe('signedIn');
  });
});

describe('keluar', () => {
  test.each([
    ['server menerima', () => ok({ message: 'ok' }), true],
    ['server tidak terjangkau', offline, false],
  ])('sesi lokal dan data pengguna terhapus saat %s', async (_, reply, confirmed) => {
    await secureSession.save('refresh-1');
    useSession.setState({ status: 'signedIn', accessToken: 'akses' });
    queryClient.setQueryData(['profil'], { name: 'Budi' });
    const server = fakeApi({ 'POST /auth/logout': reply, 'POST /auth/logout-all': reply });

    await expect(auth.logout()).resolves.toBe(confirmed);
    expect(await secureSession.load()).toBeNull();
    expect(useSession.getState()).toMatchObject({ status: 'signedOut', accessToken: null });
    expect(queryClient.getQueryData(['profil'])).toBeUndefined();

    await secureSession.save('refresh-1');
    await expect(auth.logoutAll()).resolves.toBe(confirmed);
    expect(server.calls).toEqual(['POST /auth/logout', 'POST /auth/logout-all']);
    expect(await secureSession.load()).toBeNull();
  });
});
