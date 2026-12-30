import { userEvent } from '@testing-library/react-native';
import { act, screen } from 'expo-router/testing-library';
import { getGoogleIdToken, isGoogleAvailable } from '../src/lib/google';
import { queryClient } from '../src/lib/query-client';
import { useSession } from '../src/stores/session';
import { fail } from './fake-api';
import { openApp, press, resetApp, signedIn, type } from './open-app';

jest.mock('../src/lib/google', () => ({
  isGoogleAvailable: jest.fn(() => true),
  getGoogleIdToken: jest.fn(async () => 'token-google'),
}));

beforeEach(async () => {
  jest.mocked(isGoogleAvailable).mockReturnValue(true);
  await resetApp();
});
afterEach(() => queryClient.clear());

describe('belum masuk', () => {
  test('layar pembuka mengarah ke Daftar dan Masuk', async () => {
    const { app } = await openApp();
    expect(await screen.findByText('Lihat sisa jatahmu sebelum belanja')).toBeOnTheScreen();

    await press('Daftar dengan email');
    expect(app.getPathname()).toBe('/register');
    await press('Kembali');
    await press(/Masuk/);
    expect(app.getPathname()).toBe('/login');
  });

  test('daftar: isian diperiksa sebelum dikirim', async () => {
    const { server } = await openApp({}, { url: '/register' });
    await type('Email', 'bukan-email');
    await type('Password', 'pendek');
    await press('Daftar');

    expect(screen.getByText('Nama wajib diisi')).toBeOnTheScreen();
    expect(screen.getByText('Format email tidak valid')).toBeOnTheScreen();
    expect(server.calls).toEqual([]);
  });

  test('daftar: berhasil langsung membuka Hari ini', async () => {
    const sent: object[] = [];
    const register = (body: object) => {
      sent.push(body);
      return signedIn();
    };
    await openApp({ 'POST /auth/register': register }, { url: '/register' });
    await type('Nama', 'Budi');
    await type('Email', 'budi@contoh.com');
    await type('Password', 'rahasia123');
    await press('Daftar');

    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
    expect(sent).toEqual([{ name: 'Budi', email: 'budi@contoh.com', password: 'rahasia123' }]);
  });

  test('daftar: email terpakai tampil di kolomnya dan isian tidak hilang', async () => {
    await openApp(
      { 'POST /auth/register': () => fail(409, 'EMAIL_TAKEN', 'Email sudah terdaftar') },
      { url: '/register' },
    );
    await type('Nama', 'Budi');
    await type('Email', 'budi@contoh.com');
    await type('Password', 'rahasia123');
    await press('Daftar');

    expect(await screen.findByText('Email sudah terdaftar')).toBeOnTheScreen();
    expect(screen.getByLabelText('Email')).toHaveDisplayValue('budi@contoh.com');
    expect(useSession.getState().status).toBe('signedOut');
  });

  test('masuk: password salah tampil di formulir', async () => {
    await openApp(
      { 'POST /auth/login': () => fail(401, 'INVALID_CREDENTIALS', 'Email atau password salah') },
      { url: '/login' },
    );
    await type('Email', 'budi@contoh.com');
    await type('Password', 'salah');
    await press('Masuk');

    expect(await screen.findByText('Email atau password salah')).toBeOnTheScreen();
  });

  test('masuk: tombol ditekan berulang hanya mengirim satu permintaan', async () => {
    let reply = () => {};
    const { server } = await openApp(
      {
        'POST /auth/login': () =>
          new Promise((resolve) => {
            reply = () => resolve(signedIn());
          }),
      },
      { url: '/login' },
    );
    await type('Email', 'budi@contoh.com');
    await type('Password', 'rahasia123');
    const button = screen.getByRole('button', { name: 'Masuk' });
    await userEvent.press(button);
    await userEvent.press(button);
    expect(button).toBeBusy();
    expect(server.count('POST /auth/login')).toBe(1);

    await act(async () => reply());
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
  });

  test('password bisa dilihat dan disembunyikan lagi', async () => {
    await openApp({}, { url: '/login' });
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    await press('Lihat password');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    await press('Sembunyikan password');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
  });

  test('Google: masuk, batal, dan disembunyikan di Expo Go', async () => {
    const { server } = await openApp({ 'POST /auth/oauth/google': signedIn });
    jest.mocked(getGoogleIdToken).mockResolvedValueOnce(null);
    await press('Lanjut dengan Google');
    expect(server.calls).toEqual([]);
    expect(screen.queryByRole('alert')).toBeNull();

    await press('Lanjut dengan Google');
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
  });

  test('tombol Google disembunyikan bila tidak tersedia', async () => {
    jest.mocked(isGoogleAvailable).mockReturnValue(false);
    await openApp();
    expect(screen.queryByText('Lanjut dengan Google')).toBeNull();
    expect(screen.getByText('Daftar dengan email')).toBeOnTheScreen();
  });
});
