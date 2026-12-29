import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { offline, ok } from './fake-api';
import { openApp, press, profile, resetApp, tokens } from './open-app';

beforeEach(resetApp);
afterEach(() => queryClient.clear());

describe('Hari ini', () => {
  test('navigasi bawah berpindah antara Hari ini dan Pengaturan', async () => {
    const { app } = await openApp({}, { session: true });
    await userEvent.press(await screen.findByRole('tab', { name: 'Pengaturan' }));
    expect(app.getPathname()).toBe('/settings');
    expect(screen.getByRole('tab', { name: 'Pengaturan' })).toBeSelected();

    await userEvent.press(screen.getByRole('tab', { name: 'Hari ini' }));
    expect(app.getPathname()).toBe('/');
  });

  test('tanpa internet: sesi tetap ada dan bisa dicoba lagi', async () => {
    const refresh = jest.fn(offline);
    await openApp({ 'POST /auth/refresh': () => refresh() ?? ok(tokens) }, { session: true });
    expect(await screen.findByText('Tidak bisa terhubung ke server')).toBeOnTheScreen();
    expect(await secureSession.load()).toBe('refresh-1');

    refresh.mockImplementation(() => undefined as never);
    await press('Coba lagi');
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
    expect(screen.queryByText('Tidak bisa terhubung ke server')).toBeNull();
  });

  test('profil gagal dimuat di tengah jalan juga bisa dicoba lagi', async () => {
    queryClient.setDefaultOptions({ queries: { retry: false } });
    let online = false;
    await openApp({ 'GET /users/me': () => (online ? ok(profile) : offline()) }, { session: true });
    expect(await screen.findByText('Tidak bisa terhubung ke server')).toBeOnTheScreen();

    online = true;
    await press('Coba lagi');
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
  });
});
