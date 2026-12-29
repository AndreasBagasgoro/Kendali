import { userEvent, waitFor } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { fail, offline, ok } from './fake-api';
import { openApp, press, profile, resetApp, type, type Routes } from './open-app';

jest.mock('../src/lib/google', () => ({
  isGoogleAvailable: jest.fn(() => true),
  getGoogleIdToken: jest.fn(async () => 'token-google'),
}));

beforeEach(resetApp);
afterEach(() => queryClient.clear());

describe('Pengaturan', () => {
  const settings = (routes: Routes = {}) => openApp(routes, { session: true, url: '/settings' });

  test('menampilkan profil', async () => {
    await settings();
    expect(await screen.findByText('budi@contoh.com')).toBeOnTheScreen();
    expect(screen.getByText('Jakarta')).toBeOnTheScreen();
  });

  test('mengubah nama', async () => {
    let name = 'Budi';
    const { app } = await settings({
      'GET /users/me': () => ok({ ...profile, name }),
      'PATCH /users/me': (body) => {
        name = body.name;
        return ok({ ...profile, name });
      },
    });
    await userEvent.press(await screen.findByRole('button', { name: 'Nama, Budi' }));
    await userEvent.clear(screen.getByLabelText('Nama'));
    await press('Simpan');
    expect(screen.getByText('Nama wajib diisi')).toBeOnTheScreen();

    await type('Nama', 'Budi Santoso');
    await press('Simpan');
    expect(await screen.findByRole('button', { name: 'Nama, Budi Santoso' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/settings');
  });

  test('mengubah zona waktu', async () => {
    let timezone = 'Asia/Jakarta';
    await settings({
      'GET /users/me': () => ok({ ...profile, timezone }),
      'PATCH /users/me': (body) => {
        timezone = body.timezone;
        return ok({ ...profile, timezone });
      },
    });
    await userEvent.press(await screen.findByRole('button', { name: 'Zona waktu, Jakarta' }));
    expect(screen.getByRole('radio', { name: 'Jakarta (WIB)' })).toBeChecked();
    await userEvent.press(screen.getByRole('radio', { name: 'Makassar (WITA)' }));
    expect(
      await screen.findByRole('button', { name: 'Zona waktu, Makassar' }),
    ).toBeOnTheScreen();
  });

  test('ganti password: salah di kolomnya, lalu berhasil dan keluar', async () => {
    let correct = false;
    await settings({
      'PATCH /users/me/password': () =>
        correct ? ok({}) : fail(401, 'WRONG_PASSWORD', 'Password lama salah'),
    });
    await userEvent.press(await screen.findByRole('button', { name: 'Password, Ganti' }));
    await type('Password lama', 'salah');
    await type('Password baru', 'rahasia456');
    await press('Ganti password');
    expect(await screen.findByText('Password lama salah')).toBeOnTheScreen();

    correct = true;
    await press('Ganti password');
    expect(await screen.findByText('Lihat sisa jatahmu sebelum belanja')).toBeOnTheScreen();
  });

  test('akun Google tanpa password: membuat password', async () => {
    let methods = ['google'];
    await settings({
      'GET /users/me/identities': () => ok(methods),
      'POST /users/me/identities/password': () => {
        methods = ['google', 'password'];
        return ok({});
      },
    });
    expect(await screen.findByText('Tertaut')).toBeOnTheScreen();
    await press('Password, Buat');
    expect(screen.queryByLabelText('Password lama')).toBeNull();
    await type('Password baru', 'rahasia456');
    await press('Buat password');
    expect(await screen.findByRole('button', { name: 'Password, Ganti' })).toBeOnTheScreen();
  });

  test('menautkan Google; kegagalan dijelaskan', async () => {
    let methods = ['password'];
    let taken = true;
    await settings({
      'GET /users/me/identities': () => ok(methods),
      'POST /users/me/identities/google': () => {
        if (taken) return fail(409, 'GOOGLE_ALREADY_LINKED', 'Akun Google sudah dipakai');
        methods = ['password', 'google'];
        return ok({});
      },
    });
    await userEvent.press(await screen.findByRole('button', { name: 'Google, Tautkan' }));
    expect(await screen.findByText('Akun Google sudah dipakai')).toBeOnTheScreen();

    taken = false;
    await press('Google, Tautkan');
    expect(await screen.findByText('Tertaut')).toBeOnTheScreen();
    expect(screen.queryByText('Akun Google sudah dipakai')).toBeNull();
  });

  test('keluar tetap berhasil walau tanpa internet', async () => {
    await settings({ 'POST /auth/logout': offline });
    await userEvent.press(await screen.findByRole('button', { name: 'Keluar' }));
    expect(await screen.findByText('Lihat sisa jatahmu sebelum belanja')).toBeOnTheScreen();
    expect(await secureSession.load()).toBeNull();
  });

  test('keluar dari semua perangkat meminta konfirmasi', async () => {
    const { server } = await settings({ 'POST /auth/logout-all': () => ok({}) });
    await userEvent.press(
      await screen.findByRole('button', { name: 'Keluar dari semua perangkat' }),
    );
    expect(screen.getByText('Keluar dari semua perangkat?')).toBeOnTheScreen();
    await press('Batal');
    expect(screen.queryByText('Keluar dari semua perangkat?')).toBeNull();
    expect(server.count('POST /auth/logout-all')).toBe(0);

    await press('Keluar dari semua perangkat');
    await press('Keluar dari semua');
    expect(await screen.findByText('Lihat sisa jatahmu sebelum belanja')).toBeOnTheScreen();
    expect(server.count('POST /auth/logout-all')).toBe(1);
  });

  test('keluar semua: diberi tahu bila server belum mengonfirmasi', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await settings({ 'POST /auth/logout-all': offline });
    await userEvent.press(
      await screen.findByRole('button', { name: 'Keluar dari semua perangkat' }),
    );
    await press('Keluar dari semua');
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Perangkat lain mungkin masih masuk',
        expect.stringContaining('server'),
      ),
    );
  });

  test('tanpa internet pengguna masih bisa keluar', async () => {
    await openApp(
      { 'POST /auth/refresh': offline, 'GET /users/me': offline, 'GET /users/me/identities': offline, 'POST /auth/logout': offline },
      { session: true, url: '/settings' },
    );
    await press('Keluar');
    expect(await screen.findByText('Lihat sisa jatahmu sebelum belanja')).toBeOnTheScreen();
  });
});
