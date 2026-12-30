import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import { offline } from './fake-api';
import { habitApi, journal, sport, TODAY, walk } from './habit-api';
import { openApp, press, resetApp, type Routes } from './open-app';

jest.mock('../src/lib/date', () => ({
  ...jest.requireActual('../src/lib/date'),
  todayDate: () => '2026-12-20',
}));

const openHabits = (routes: Routes) => openApp(routes, { session: true, url: '/habits' });
const openDetail = async (routes: Routes, name = 'Jalan pagi') => {
  const opened = await openHabits(routes);
  await userEvent.press(await screen.findByRole('button', { name: new RegExp(`^${name}, `) }));
  await screen.findByRole('header', { name });
  return opened;
};
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const day = (label: string) => screen.findByLabelText(label);

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Menandai dari daftar', () => {
  test('"Tandai" langsung menyimpan selesai untuk hari ini', async () => {
    const { routes, sent } = habitApi([walk, journal]);
    await openHabits(routes);
    await userEvent.press(await button('Tandai Jalan pagi'));
    expect(await button('Jalan pagi selesai, ubah')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Tandai Jalan pagi' })).toBeNull();
    expect(sent).toEqual([{ date: TODAY, status: 'done' }]);
    // Yang tidak dijadwalkan hari ini tidak ditawari.
    expect(screen.queryByRole('button', { name: 'Tandai Menulis jurnal' })).toBeNull();
  });

  test('status yang sudah ada bisa diganti menjadi dilewati, lalu dibatalkan', async () => {
    const { routes, sent } = habitApi([walk]);
    await openHabits(routes);
    await userEvent.press(await button('Tandai Jalan pagi'));
    await userEvent.press(await button('Jalan pagi selesai, ubah'));
    expect(screen.getByRole('header', { name: 'Hari ini, 20 Desember' })).toBeOnTheScreen();
    expect(screen.getByText('Jalan pagi, sekarang selesai.')).toBeOnTheScreen();
    await press(/^Lewati/);
    await userEvent.press(await button('Jalan pagi dilewati, ubah'));
    await press(/^Batalkan tanda/);
    expect(await button('Tandai Jalan pagi')).toBeOnTheScreen();
    expect(sent.map(({ status }) => status)).toEqual(['done', 'skipped', null]);
  });

  test('memilih status yang sama atau menutup lembar tidak mengirim apa pun', async () => {
    const { routes, sent } = habitApi([{ ...walk, today: { isDue: true, status: 'done' } }], { [TODAY]: 'done' });
    await openHabits(routes);
    await userEvent.press(await button('Jalan pagi selesai, ubah'));
    await press(/^Selesai/);
    await press('Jalan pagi selesai, ubah');
    await press('Tutup');
    expect(screen.queryByText('Jalan pagi, sekarang selesai.')).toBeNull();
    expect(sent).toEqual([]);
  });

  test('ditekan dua kali hanya mengirim satu permintaan', async () => {
    const { routes, sent } = habitApi([walk]);
    const route = `PUT /habits/${walk.habitId}/logs/${TODAY}`;
    const mark = routes[route];
    let reply = () => {};
    routes[route] = async (...request) => {
      await new Promise<void>((resolve) => (reply = resolve));
      return mark(...request);
    };
    const { server } = await openHabits(routes);
    await userEvent.press(await button('Tandai Jalan pagi'));
    await press('Tandai Jalan pagi');
    expect(server.count(route)).toBe(1);
    reply();
    expect(await button('Jalan pagi selesai, ubah')).toBeOnTheScreen();
    expect(sent).toHaveLength(1);
  });

  test('balasan yang hilang: pesannya tampil dan keadaan sebenarnya dimuat ulang', async () => {
    const { routes } = habitApi([walk]);
    const route = `PUT /habits/${walk.habitId}/logs/${TODAY}`;
    const mark = routes[route];
    routes[route] = (...request) => {
      void mark(...request);
      return offline();
    };
    await openHabits(routes);
    await userEvent.press(await button('Tandai Jalan pagi'));
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    expect(await button('Jalan pagi selesai, ubah')).toBeOnTheScreen();
  });
});

describe('Detail habit', () => {
  const logs = () => ({ '2026-12-12': 'done', '2026-12-13': 'done', '2026-12-15': 'skipped' }) as const;
  const walked = { ...walk, hasLogs: true, streak: { count: 12, unit: 'day' as const }, consistency: 89 };

  test('menampilkan streak, konsistensi, dan arti setiap tanggal', async () => {
    const { app } = await openDetail(habitApi([walked], { ...logs() }).routes);
    expect(app.getPathname()).toBe(`/habit/${walk.habitId}`);
    expect(screen.getByLabelText('Streak, 12 hari')).toBeOnTheScreen();
    expect(screen.getByLabelText('Konsistensi, 89%')).toBeOnTheScreen();
    expect(screen.getByText('Desember 2026')).toBeOnTheScreen();
    expect(await day('12 Desember 2026, selesai')).toBeOnTheScreen();
    expect(screen.getByLabelText('15 Desember 2026, dilewati')).toBeOnTheScreen();
    expect(screen.getByLabelText('14 Desember 2026, terlewat')).toBeOnTheScreen();
    expect(screen.getByLabelText('4 Desember 2026')).toBeOnTheScreen();
    expect(screen.getByText('Terlewat')).toBeOnTheScreen();
  });

  test('hanya hari ini sampai 7 hari sebelumnya yang bisa ditekan', async () => {
    await openDetail(habitApi([walked], { ...logs() }).routes);
    await day('12 Desember 2026, selesai');
    expect(screen.queryByRole('button', { name: /^12 Desember/ })).toBeNull();
    expect(screen.getByRole('button', { name: '13 Desember 2026, selesai' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '20 Desember 2026, belum ditandai' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^21 Desember/ })).toBeNull();
  });

  test('hari di luar jadwal tidak bisa ditekan', async () => {
    await openDetail(habitApi([journal]).routes, 'Menulis jurnal');
    expect(await button('18 Desember 2026, terlewat')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^19 Desember/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Tandai/ })).toBeNull();
  });

  test('hari yang terlewat bisa ditandai dari kalender', async () => {
    const { routes, sent } = habitApi([walked], { ...logs() });
    await openDetail(routes);
    await userEvent.press(await button('14 Desember 2026, terlewat'));
    expect(screen.getByRole('header', { name: 'Senin, 14 Desember' })).toBeOnTheScreen();
    expect(screen.getByText('Jalan pagi, sekarang terlewat.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Batalkan tanda/ })).toBeNull();
    await press(/^Selesai/);
    expect(await button('14 Desember 2026, selesai')).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak, 3 hari')).toBeOnTheScreen();
    expect(sent).toEqual([{ date: '2026-12-14', status: 'done' }]);
  });

  test('jadwal mingguan: kemajuannya tampil, tanpa hari terlewat', async () => {
    const met = { ...sport, week: { done: 3, target: 3 }, today: { isDue: false, status: null } };
    const { routes, sent } = habitApi([met]);
    await openDetail(routes, 'Olahraga');
    expect(screen.getByLabelText('Streak, 0 minggu')).toBeOnTheScreen();
    expect(screen.getByLabelText('Konsistensi, belum ada')).toBeOnTheScreen();
    expect(screen.getByText('3 kali seminggu, sudah 3')).toBeOnTheScreen();
    await button('18 Desember 2026, belum ditandai');
    expect(screen.queryByText('Terlewat')).toBeNull();
    // Targetnya sudah tercapai, tetapi hari ini tetap boleh ditandai.
    await press('Tandai Olahraga');
    await button('Olahraga selesai, ubah');
    expect(sent).toEqual([{ date: TODAY, status: 'done' }]);
  });

  test('bulan lain dimuat saat dibuka, dan bisa dicoba lagi bila gagal', async () => {
    const { routes } = habitApi([walked], { ...logs() });
    const path = `GET /habits/${walk.habitId}/days`;
    const load = routes[path];
    let isOnline = true;
    routes[path] = (...request) => (isOnline ? load(...request) : offline());
    const { server } = await openDetail(routes);
    await day('12 Desember 2026, selesai');
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled();
    isOnline = false;
    await press('Bulan sebelumnya');
    expect(screen.getByText('November 2026')).toBeOnTheScreen();
    await userEvent.press(await button('Coba lagi'));
    isOnline = true;
    await userEvent.press(await button('Coba lagi'));
    expect(await screen.findByText('Dilewati')).toBeOnTheScreen();
    expect(server.calls).toContain(`${path}?month=2026-11`);
  });

  test('habit dengan riwayat hanya bisa diarsipkan, setelah konfirmasi', async () => {
    const { routes, sent } = habitApi([walked, journal], { ...logs() });
    const { app } = await openDetail(routes);
    expect(screen.queryByRole('button', { name: 'Hapus habit' })).toBeNull();
    await press('Arsipkan habit');
    expect(screen.getByText('Arsipkan Jalan pagi?')).toBeOnTheScreen();
    await press('Batal');
    expect(sent).toEqual([]);
    await press('Arsipkan habit');
    await press('Arsipkan');
    expect(await button('Habit diarsipkan, 1')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/habits');
  });

  test('habit yang belum pernah ditandai bisa dihapus permanen', async () => {
    const { app } = await openDetail(habitApi([walk, journal]).routes);
    expect(screen.queryByRole('button', { name: 'Arsipkan habit' })).toBeNull();
    await press('Hapus habit');
    await press('Hapus');
    expect(await button(/^Menulis jurnal/)).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/habits');
    expect(screen.queryByText('Jalan pagi')).toBeNull();
  });

  test('bila ternyata sudah punya riwayat, alasannya tampil dan pilihannya menjadi arsipkan', async () => {
    const habits = [walk];
    const { routes, logs: saved } = habitApi(habits);
    await openDetail(routes);
    saved[TODAY] = 'done';
    habits[0] = { ...walk, hasLogs: true };
    await press('Hapus habit');
    await press('Hapus');
    expect(await screen.findByText('Habit ini sudah punya riwayat')).toBeOnTheScreen();
    expect(await button('Arsipkan habit')).toBeOnTheScreen();
  });

  test('habit yang tidak ada dijelaskan', async () => {
    await openApp(habitApi([walk]).routes, { session: true, url: '/habit/tidak-ada' });
    expect(await screen.findByText('Habit ini tidak ditemukan.')).toBeOnTheScreen();
  });
});
