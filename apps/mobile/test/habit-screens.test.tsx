import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import { fail, offline } from './fake-api';
import { habitApi, journal, sport, walk } from './habit-api';
import { openApp, press, resetApp, type, type Routes } from './open-app';

const openHabits = (routes: Routes) => openApp(routes, { session: true, url: '/habits' });
const pick = (name: string) => userEvent.press(screen.getByRole('radio', { name }));
const toggle = (name: string) => userEvent.press(screen.getByRole('checkbox', { name }));
const row = (name: string) => screen.findByRole('button', { name });

/** Menyimpan perubahan, lalu kembali dari detail habit ke daftarnya. */
const saveEdit = async (name: string) => {
  await press('Simpan perubahan');
  await screen.findByRole('header', { name });
  await press('Kembali');
};

const openNew = async (routes: Routes) => {
  const opened = await openHabits(routes);
  await userEvent.press(await row('Tambah habit'));
  return opened;
};
const openEdit = async (routes: Routes, name: string) => {
  const opened = await openHabits(routes);
  await userEvent.press(await row(name));
  await userEvent.press(await row('Ubah habit'));
  await screen.findByRole('header', { name: 'Ubah habit' });
  return opened;
};

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Habit', () => {
  test('habit hari ini dipisah dari yang tidak dijadwalkan hari ini', async () => {
    const { app } = await openApp(habitApi([journal, walk, sport]).routes, { session: true });
    await userEvent.press(await screen.findByRole('tab', { name: 'Habit' }));
    expect(app.getPathname()).toBe('/habits');
    expect(await row('Jalan pagi, Setiap hari')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Olahraga, 3 kali seminggu' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Menulis jurnal, Sen, Rab, Jum' })).toBeOnTheScreen();
    const order = screen.getAllByText(/^(Jalan pagi|Olahraga|Lainnya|Menulis jurnal)$/);
    expect(order.map((text) => text.props.children)).toEqual(['Jalan pagi', 'Olahraga', 'Lainnya', 'Menulis jurnal']);
  });

  test('bila tidak ada jadwal hari ini, itu dijelaskan', async () => {
    await openHabits(habitApi([journal]).routes);
    expect(await screen.findByText('Tidak ada habit yang dijadwalkan hari ini.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Menulis jurnal/ })).toBeOnTheScreen();
  });

  test('pengguna tanpa habit diajak membuat habit pertama', async () => {
    const { app } = await openHabits(habitApi([]).routes);
    expect(await screen.findByText('Mulai dengan satu habit kecil')).toBeOnTheScreen();
    await press('Tambah habit');
    await press('Simpan habit');
    expect(screen.getByText('Nama wajib diisi')).toBeOnTheScreen();
    await type('Nama', 'Baca');
    await press('Simpan habit');
    expect(await row('Baca, Setiap hari')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/habits');
  });

  test('tanpa internet bisa dicoba lagi', async () => {
    const { routes } = habitApi([walk]);
    const load = routes['GET /habits'];
    let isOnline = false;
    routes['GET /habits'] = (...request) => (isOnline ? load(...request) : offline());
    await openHabits(routes);
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    expect(screen.queryByText('Mulai dengan satu habit kecil')).toBeNull();
    isOnline = true;
    await press('Coba lagi');
    expect(await row('Jalan pagi, Setiap hari')).toBeOnTheScreen();
  });

  test('habit arsip hanya tampil di layarnya sendiri dan bisa dipulihkan', async () => {
    const { routes, sent } = habitApi([{ ...walk, isArchived: true }]);
    await openHabits(routes);
    expect(await screen.findByText('Semua habitmu sedang diarsipkan.')).toBeOnTheScreen();
    expect(screen.queryByText('Jalan pagi')).toBeNull();
    await press('Habit diarsipkan, 1');
    await press('Pulihkan Jalan pagi');
    expect(await screen.findByText('Tidak ada habit yang diarsipkan.')).toBeOnTheScreen();
    await press('Kembali');
    expect(await row('Jalan pagi, Setiap hari')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Habit diarsipkan/ })).toBeNull();
    expect(sent).toEqual([{ isArchived: false }]);
  });
});

describe('Tambah habit', () => {
  test.each([
    ['Setiap hari', async () => {}, { type: 'days', days: [1, 2, 3, 4, 5, 6, 7] }, 'Setiap hari'],
    [
      'Hari tertentu',
      async () => {
        await toggle('Jumat');
        await toggle('Senin');
        await toggle('Selasa');
        await toggle('Selasa');
      },
      { type: 'days', days: [1, 5] },
      'Sen, Jum',
    ],
    ['Beberapa kali seminggu', () => pick('4 kali seminggu'), { type: 'weekly', times: 4 }, '4 kali seminggu'],
  ])('jadwal "%s"', async (kind, choose, schedule, text) => {
    const { routes, sent } = habitApi([walk]);
    await openNew(routes);
    await type('Nama', 'Baca');
    await pick('Buku');
    await pick(kind);
    await choose();
    await press('Simpan habit');
    expect(await row(`Baca, ${text}`)).toBeOnTheScreen();
    expect(sent).toEqual([{ name: 'Baca', icon: 'read', schedule, clientRequestId: expect.any(String) }]);
  });

  test('tanpa hari yang dipilih: dijelaskan, lalu hilang setelah hari dipilih', async () => {
    const { routes, sent } = habitApi([walk]);
    await openNew(routes);
    await type('Nama', 'Baca');
    await pick('Hari tertentu');
    await press('Simpan habit');
    expect(screen.getByText('Pilih minimal satu hari')).toBeOnTheScreen();
    expect(sent).toEqual([]);
    await toggle('Minggu');
    expect(screen.queryByText('Pilih minimal satu hari')).toBeNull();
  });

  test('pilihan hari tidak hilang saat melihat bentuk jadwal lain', async () => {
    await openNew(habitApi([walk]).routes);
    await pick('Hari tertentu');
    await toggle('Rabu');
    await pick('Beberapa kali seminggu');
    await pick('Hari tertentu');
    expect(screen.getByRole('checkbox', { name: 'Rabu' })).toBeChecked();
  });

  test('kiriman ulang memakai kode yang sama, dan perubahan isiannya tetap tersimpan', async () => {
    const { routes, sent } = habitApi([walk]);
    const create = routes['POST /habits'];
    let isLost = true;
    routes['POST /habits'] = (...request) => {
      const reply = create(...request);
      return isLost ? offline() : reply;
    };
    await openNew(routes);
    await type('Nama', 'Baca');
    await press('Simpan habit');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();

    isLost = false;
    await type('Nama', ' buku');
    await press('Simpan habit');
    expect(await row('Baca buku, Setiap hari')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Baca, Setiap hari' })).toBeNull();
    expect(sent[1].clientRequestId).toBe(sent[0].clientRequestId);
  });

  test('habit yang tersimpan tanpa balasan sudah tampil saat pengguna kembali', async () => {
    const { routes } = habitApi([walk]);
    const create = routes['POST /habits'];
    routes['POST /habits'] = (...request) => {
      void create(...request);
      return offline();
    };
    await openNew(routes);
    await type('Nama', 'Baca');
    await press('Simpan habit');
    await screen.findByText(/Tidak bisa terhubung ke server/);
    await press('Kembali');
    expect(await row('Baca, Setiap hari')).toBeOnTheScreen();
  });
});

describe('Ubah habit', () => {
  test('isian lama tampil, dan jadwal yang tidak berubah tidak diberi catatan', async () => {
    const { routes, sent } = habitApi([walk]);
    const { app } = await openEdit(routes, 'Jalan pagi, Setiap hari');
    expect(screen.getByRole('radio', { name: 'Sepatu' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Setiap hari' })).toBeChecked();
    expect(screen.queryByText(/Berlaku mulai hari ini/)).toBeNull();
    await userEvent.clear(screen.getByLabelText('Nama'));
    await type('Nama', 'Jalan sore');
    await saveEdit('Jalan sore');
    expect(await row('Jalan sore, Setiap hari')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/habits');
    expect(sent).toEqual([{ name: 'Jalan sore', icon: 'walk', schedule: walk.schedule }]);
  });

  test('mengubah hari: berlaku mulai hari ini dan streak berlanjut', async () => {
    const { routes } = habitApi([journal]);
    await openEdit(routes, 'Menulis jurnal, Sen, Rab, Jum');
    expect(screen.getByRole('checkbox', { name: 'Rabu' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Selasa' })).not.toBeChecked();
    await toggle('Selasa');
    expect(screen.getByText('Berlaku mulai hari ini. Streak tetap berlanjut.')).toBeOnTheScreen();
    await toggle('Selasa');
    expect(screen.queryByText(/Berlaku mulai hari ini/)).toBeNull();
    await toggle('Sabtu');
    await saveEdit('Menulis jurnal');
    expect(await row('Menulis jurnal, Sen, Rab, Jum, Sab')).toBeOnTheScreen();
  });

  test('mengganti bentuk jadwal: diberi tahu bahwa streak mulai dari awal', async () => {
    const { routes } = habitApi([sport]);
    await openEdit(routes, 'Olahraga, 3 kali seminggu');
    expect(screen.getByRole('radio', { name: '3 kali seminggu' })).toBeChecked();
    await pick('Setiap hari');
    expect(
      screen.getByText('Berlaku mulai hari ini. Streak mulai dari awal karena bentuk jadwalnya berubah.'),
    ).toBeOnTheScreen();
    await saveEdit('Olahraga');
    expect(await row('Olahraga, Setiap hari')).toBeOnTheScreen();
  });

  test('penolakan server tampil di formulir', async () => {
    const { routes } = habitApi([walk]);
    routes[`PATCH /habits/${walk.habitId}`] = () => fail(409, 'HABIT_ARCHIVED', 'Habit ini sudah diarsipkan');
    await openEdit(routes, 'Jalan pagi, Setiap hari');
    await press('Simpan perubahan');
    expect(await screen.findByText('Habit ini sudah diarsipkan')).toBeOnTheScreen();
  });

  test('habit yang tidak ada dijelaskan', async () => {
    await openApp(habitApi([walk]).routes, { session: true, url: '/habit/tidak-ada/edit' });
    expect(await screen.findByText('Habit ini tidak ditemukan.')).toBeOnTheScreen();
  });
});
