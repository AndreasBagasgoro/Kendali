import { act, userEvent } from '@testing-library/react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import { AppState } from 'react-native';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { fakeApi, offline, ok } from './fake-api';
import { bca, financeApi, gopay, transaction } from './finance-api';
import { habit, habitApi, journal, sport, TODAY, walk } from './habit-api';
import { openApp, press, profile, resetApp, tokens, type, type Routes } from './open-app';

const TOMORROW = '2026-12-21';
let mockToday = '2026-12-20';
jest.mock('../src/lib/date', () => ({
  ...jest.requireActual('../src/lib/date'),
  todayDate: () => mockToday,
}));

const listeners = new Set<(state: string) => void>();
const setAppState = (state: string) =>
  act(async () => {
    listeners.forEach((listener) => listener(state));
    await jest.advanceTimersByTimeAsync(20);
  });

type Habits = Parameters<typeof habitApi>[0];
function homeApi(habits: Habits, accounts = [bca, gopay], transactions: object[] = []): Routes {
  return { ...financeApi(accounts, transactions), ...habitApi(habits).routes };
}
const openHome = (routes: Routes) => openApp(routes, { session: true });
const button = (name: string | RegExp) => screen.findByRole('button', { name });

beforeEach(async () => {
  mockToday = TODAY;
  listeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.add(listener as (state: string) => void);
    return { remove: () => listeners.delete(listener as (state: string) => void) } as never;
  });
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Isi Hari ini', () => {
  test('saldo, belanja hari ini, habit, dan transaksi hari ini', async () => {
    const weekly = { ...sport, week: { done: 1, target: 3 } };
    const walked = { ...walk, streak: { count: 12, unit: 'day' as const } };
    const { app, server } = await openHome(
      homeApi([walked, weekly, journal], undefined, [transaction({ note: 'Makan siang' })]),
    );
    expect(await screen.findByText('Rp12.180.500,50')).toBeOnTheScreen();
    expect(screen.getByText('Minggu, 20 Desember')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Budi' })).toBeOnTheScreen();
    expect(await screen.findByLabelText('Belanja hari ini, Rp3.275.000')).toBeOnTheScreen();
    expect(server.calls).toContain(`GET /transactions/summary?from=${TODAY}&to=${TODAY}`);
    expect(await button('Jalan pagi, Streak 12 hari')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Olahraga, 1 dari 3 minggu ini' })).toBeOnTheScreen();
    // Tidak dijadwalkan hari ini.
    expect(screen.queryByText('Menulis jurnal')).toBeNull();
    expect(await button('Makan siang, BCA, −Rp27.000')).toBeOnTheScreen();
    expect(server.calls).toContain(`GET /transactions?from=${TODAY}&to=${TODAY}&limit=5`);
    expect(screen.queryByText('Periksa profil')).toBeNull();
    await press('Lihat semua transaksi');
    expect(app.getPathname()).toBe('/transactions');
  });

  test('"Tandai" mengubah baris dan hitungannya', async () => {
    await openHome(homeApi([walk]));
    expect(await screen.findByText('0 dari 1 selesai')).toBeOnTheScreen();
    await press('Tandai Jalan pagi');
    expect(await button('Jalan pagi selesai, ubah')).toBeOnTheScreen();
    expect(screen.getByText('Semua selesai')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Jalan pagi, Streak 1 hari' })).toBeOnTheScreen();
  });

  test('habit yang dilewati tidak ikut dihitung', async () => {
    const marked = (status: 'done' | 'skipped') => ({ today: { isDue: true, status } });
    await openHome(homeApi([habit(1, 'Satu', marked('done')), habit(2, 'Dua', marked('skipped'))]));
    expect(await screen.findByText('Semua selesai')).toBeOnTheScreen();
  });

  test('pengguna baru diajak membuat akun dan habit', async () => {
    const { app } = await openHome(homeApi([], []));
    expect(await screen.findByText('Mulai dengan akun pertamamu')).toBeOnTheScreen();
    expect(await screen.findByText('Mulai dengan satu habit kecil')).toBeOnTheScreen();
    expect(screen.queryByText('Belanja hari ini')).toBeNull();
    expect(screen.queryByText('Transaksi hari ini')).toBeNull();
    await press('Tambah habit');
    expect(app.getPathname()).toBe('/habit/new');
  });

  test('sudah punya akun tetapi belum ada habit dan transaksi', async () => {
    await openHome(homeApi([]));
    expect(await screen.findByText('Belum ada transaksi hari ini.')).toBeOnTheScreen();
    expect(await button('Tambah habit')).toBeOnTheScreen();
    expect(screen.queryByText('Mulai dengan akun pertamamu')).toBeNull();
  });

  test('tidak ada habit yang dijadwalkan hari ini', async () => {
    await openHome(homeApi([journal]));
    expect(await screen.findByText('Tidak ada habit yang dijadwalkan hari ini.')).toBeOnTheScreen();
  });
});

describe('Sebagian data gagal dimuat', () => {
  const breakable = (routes: Routes, names: string[]) => {
    const state = { isOnline: false };
    for (const name of names) {
      const load = routes[name];
      routes[name] = (...request) => (state.isOnline ? load(...request) : offline());
    }
    return state;
  };

  test('habit gagal: bagian uang tetap tampil', async () => {
    const routes = homeApi([walk]);
    const state = breakable(routes, ['GET /habits']);
    await openHome(routes);
    expect(await screen.findByText('Habit belum bisa dimuat.')).toBeOnTheScreen();
    expect(screen.getByText('Rp12.180.500,50')).toBeOnTheScreen();
    expect(await screen.findByText('Belum ada transaksi hari ini.')).toBeOnTheScreen();
    state.isOnline = true;
    await press('Coba lagi');
    expect(await button('Tandai Jalan pagi')).toBeOnTheScreen();
  });

  test('uang gagal: habit tetap bisa ditandai', async () => {
    const routes = homeApi([walk]);
    const state = breakable(routes, ['GET /accounts', 'GET /transactions', 'GET /transactions/summary']);
    await openHome(routes);
    expect(await screen.findByText('Data uang belum bisa dimuat.')).toBeOnTheScreen();
    await press('Tandai Jalan pagi');
    expect(await button('Jalan pagi selesai, ubah')).toBeOnTheScreen();
    state.isOnline = true;
    await press('Coba lagi');
    expect(await screen.findByText('Rp12.180.500,50')).toBeOnTheScreen();
  });

  test('tanpa internet: sesi tetap ada dan bisa dicoba lagi', async () => {
    const refresh = jest.fn(offline);
    await openHome({ ...homeApi([walk]), 'POST /auth/refresh': () => refresh() ?? ok(tokens) });
    expect(await screen.findByText('Tidak bisa terhubung ke server')).toBeOnTheScreen();
    expect(await secureSession.load()).toBe('refresh-1');

    refresh.mockImplementation(() => undefined as never);
    await press('Coba lagi');
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
    expect(screen.queryByText('Tidak bisa terhubung ke server')).toBeNull();
  });

  test('profil gagal dimuat di tengah jalan juga bisa dicoba lagi', async () => {
    let online = false;
    await openHome({ ...homeApi([walk]), 'GET /users/me': () => (online ? ok(profile) : offline()) });
    expect(await screen.findByText('Tidak bisa terhubung ke server')).toBeOnTheScreen();

    online = true;
    await press('Coba lagi');
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
  });
});

describe('Hari berganti', () => {
  test.each([
    ['saat aplikasi tetap terbuka', () => act(() => jest.advanceTimersByTimeAsync(60_000))],
    ['selama aplikasi di latar belakang', () => setAppState('active')],
  ])('%s: tanggal, belanja, transaksi, dan habit memakai hari yang baru', async (_when, wake) => {
    const habits = [{ ...walk, today: { isDue: true, status: 'done' as const } }];
    const { server } = await openHome(homeApi(habits));
    await button('Jalan pagi selesai, ubah');
    await setAppState('background');
    habits[0] = { ...walk, today: { isDue: true, status: null } } as never;
    mockToday = TOMORROW;
    await wake();
    expect(await screen.findByText('Senin, 21 Desember')).toBeOnTheScreen();
    expect(await button('Tandai Jalan pagi')).toBeOnTheScreen();
    expect(server.calls).toContain(`GET /transactions/summary?from=${TOMORROW}&to=${TOMORROW}`);
    expect(server.calls).toContain(`GET /transactions?from=${TOMORROW}&to=${TOMORROW}&limit=5`);
  });

  test('membuka aplikasi lagi memuat data terbaru', async () => {
    const accounts = [bca];
    await openHome(homeApi([walk], accounts));
    expect(await screen.findByText('Rp11.750.000')).toBeOnTheScreen();
    await setAppState('background');
    accounts[0] = { ...bca, currentBalance: '5000.00' };
    await setAppState('active');
    expect(await screen.findByText('Rp5.000')).toBeOnTheScreen();
  });

  test('isian transaksi yang belum disimpan tidak hilang', async () => {
    await openApp(homeApi([walk]), { session: true, url: '/transaction/new' });
    await screen.findByLabelText('Nominal');
    await type('Nominal', '5000');
    await setAppState('background');
    mockToday = TOMORROW;
    await setAppState('active');
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp5.000');
    // Tanggal yang sudah terisi tidak diganti diam-diam.
    expect(screen.getByRole('button', { name: 'Tanggal, Kemarin' })).toBeOnTheScreen();
  });
});

describe('Server sedang bangun', () => {
  const notice = 'Server sedang bangun. Biasanya kurang dari satu menit.';
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  /** Permintaan ditahan sampai `wake` dipanggil. */
  function sleepingServer() {
    let wake = () => {};
    const awake = new Promise<void>((resolve) => (wake = resolve));
    return { wake: () => act(async () => wake()), 'GET /health': () => awake.then(() => ok({})) };
  }
  // Lama sejak jawaban terakhir, supaya server diperiksa lagi.
  beforeEach(() => jest.useFakeTimers({ now: Date.now() + 60 * 60_000 }));

  test('membuka aplikasi menampilkan keterangan, lalu layar Hari ini', async () => {
    await secureSession.save('refresh-1');
    const { wake, ...health } = sleepingServer();
    const server = fakeApi({
      'POST /auth/refresh': () => ok(tokens),
      'GET /users/me': () => ok(profile),
      ...homeApi([walk]),
      ...health,
    });
    await renderRouter('./src/app');
    await pass(2_000);
    expect(screen.queryByText(notice)).toBeNull();
    await pass(40_000);
    expect(screen.getByText(notice)).toBeOnTheScreen();
    expect(server.count('POST /auth/refresh')).toBe(0);

    await wake();
    expect(await screen.findByRole('header', { name: 'Budi' })).toBeOnTheScreen();
    expect(screen.queryByText(notice)).toBeNull();
    expect(server.count('POST /auth/refresh')).toBe(1);
  });

  test('menyimpan setelah lama diam: isian tetap ada dan tercatat sekali', async () => {
    const routes = homeApi([walk]);
    routes['POST /transactions'] = (body) => ok(transaction(body));
    const { app, server } = await openApp(routes, { session: true, url: '/transaction/new' });
    await screen.findByLabelText('Nominal');
    await type('Nominal', '5000');
    await userEvent.press(await screen.findByRole('radio', { name: 'Makan & minum' }));
    await setAppState('background');
    const { wake, ...health } = sleepingServer();
    server.routes['GET /health'] = health['GET /health'];
    jest.setSystemTime(Date.now() + 20 * 60_000);
    await setAppState('active');
    await press('Simpan');
    await pass(30_000);
    expect(screen.getByText(notice)).toBeOnTheScreen();
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp5.000');
    expect(server.count('POST /transactions')).toBe(0);

    await wake();
    await pass(1_000);
    expect(app.getPathname()).toBe('/');
    expect(server.count('POST /transactions')).toBe(1);
    expect(screen.queryByText(notice)).toBeNull();
  });
});

test('navigasi bawah berpindah antara Hari ini dan Pengaturan', async () => {
  const { app } = await openHome(homeApi([walk]));
  await userEvent.press(await screen.findByRole('tab', { name: 'Pengaturan' }));
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByRole('tab', { name: 'Pengaturan' })).toBeSelected();

  await userEvent.press(screen.getByRole('tab', { name: 'Hari ini' }));
  expect(app.getPathname()).toBe('/');
});
