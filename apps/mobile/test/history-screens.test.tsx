import { act, fireEvent, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { addDays, monthCells, shiftMonth, todayDate } from '../src/lib/date';
import { refreshFinance } from '../src/lib/finance';
import { queryClient } from '../src/lib/query-client';
import { offline, ok } from './fake-api';
import { BCA, bca, financeApi, FOOD, food, gopay, salary, transaction } from './finance-api';
import { openApp, press, resetApp, type Routes } from './open-app';

const today = todayDate('Asia/Jakarta');
const month = today.slice(0, 7);
const lastMonth = shiftMonth(month, -1);
const lastDay = (value: string) => monthCells(value).at(-1);

const item = (number: number, data: object = {}) =>
  transaction({ transactionId: `transaksi-${number}`, note: `Belanja ${number}`, ...data });

/** Mencatat kueri setiap permintaan riwayat; `reply` menentukan jawabannya. */
function history(reply: (query: Record<string, string>) => ReturnType<typeof ok>) {
  const routes = financeApi([bca, gopay], [], [salary, food]);
  const queries: Record<string, string>[] = [];
  routes['GET /transactions'] = (_body, _headers, query) => {
    // Layar "Hari ini" di bawahnya meminta beberapa transaksi hari ini; itu bukan riwayat.
    if (query.limit && query.from) return page([]);
    queries.push(query);
    return reply(query);
  };
  return { routes, queries };
}
const page = (items: object[], nextCursor: string | null = null) => ok({ items, nextCursor });

const openHistory = (routes: Routes) => openApp(routes, { session: true, url: '/transactions' });
const pick = (name: string) => userEvent.press(screen.getByRole('radio', { name }));
/** Menggulir sampai bawah; setiap kali isinya dianggap lebih panjang, seperti daftar sungguhan. */
let height = 2000;
const scrollToEnd = async () => {
  const list = screen.getByTestId('daftar-riwayat');
  height += 1000;
  await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 600 } } });
  await fireEvent(list, 'contentSizeChange', 360, height);
  // Daftar menghitung ulang baris yang digambar beberapa saat setelah ukurannya diketahui.
  await act(() => jest.advanceTimersByTimeAsync(100));
  await userEvent.scrollTo(list, {
    y: height - 600,
    contentSize: { width: 360, height },
    layoutMeasurement: { width: 360, height: 600 },
  });
};

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Riwayat', () => {
  test('dibuka dari tab Uang dan dikelompokkan per hari', async () => {
    const { routes } = history(() => page([item(1), item(2, { txDate: '2025-12-31' })]));
    const { app } = await openApp(routes, { session: true, url: '/money' });
    await userEvent.press(await screen.findByRole('button', { name: 'Lihat semua transaksi' }));
    expect(app.getPathname()).toBe('/transactions');
    expect(await screen.findByRole('header', { name: /^Hari ini, / })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Rabu, 31 Desember 2025' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Belanja 2, BCA, −Rp27\.000/ })).toBeOnTheScreen();
  });

  test('halaman berikutnya dimuat saat digulir sampai habis', async () => {
    const { routes, queries } = history(({ cursor }) =>
      cursor ? page([item(2)]) : page([item(1)], 'halaman 2'),
    );
    await openHistory(routes);
    expect(await screen.findByText('Belanja 1')).toBeOnTheScreen();
    await scrollToEnd();
    expect(await screen.findByText('Belanja 2')).toBeOnTheScreen();
    expect(screen.getByText('Belanja 1')).toBeOnTheScreen();
    await scrollToEnd();
    expect(queries).toEqual([{}, { cursor: 'halaman 2' }]);
  });

  test('halaman berikutnya yang gagal bisa dicoba lagi', async () => {
    let isOnline = false;
    const { routes, queries } = history(({ cursor }) => {
      if (!cursor) return page([item(1)], 'halaman 2');
      return isOnline ? page([item(2)]) : offline();
    });
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await scrollToEnd();
    expect(await screen.findByText('Transaksi berikutnya gagal dimuat.')).toBeOnTheScreen();
    // Terus menggulir tidak mengulang permintaan yang gagal tanpa diminta.
    await scrollToEnd();
    expect(queries).toHaveLength(2);
    isOnline = true;
    await press('Coba lagi');
    expect(await screen.findByText('Belanja 2')).toBeOnTheScreen();
  });

  test('menggulir selagi daftar disegarkan tetap memuat halaman berikutnya', async () => {
    let finishRefresh = () => {};
    let isRefreshing = false;
    const { routes, queries } = history(({ cursor }) => (cursor ? page([item(2)]) : page([item(1)], 'halaman 2')));
    const load = routes['GET /transactions'];
    routes['GET /transactions'] = async (...request) => {
      const reply = load(...request);
      if (isRefreshing) await new Promise<void>((resolve) => (finishRefresh = resolve));
      return reply;
    };
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    isRefreshing = true;
    await act(async () => void refreshFinance());
    await scrollToEnd();
    expect(queries).toEqual([{}, {}]);
    isRefreshing = false;
    await act(async () => finishRefresh());
    expect(await screen.findByText('Belanja 2')).toBeOnTheScreen();
    expect(queries).toEqual([{}, {}, { cursor: 'halaman 2' }]);
  });

  test('filter digabung, lalu dihapus satu per satu', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await pick('Bulan ini');
    await pick('Keluar');
    await press('Akun, Semua');
    await press(/^BCA, /);
    await press('Kategori, Semua');
    await press(/^Makan & minum/);
    expect(queries).toHaveLength(1);
    await press('Tampilkan');
    expect(await screen.findByRole('button', { name: 'Hapus filter Bulan ini' })).toBeOnTheScreen();
    const range = { from: `${month}-01`, to: lastDay(month) };
    expect(queries.at(-1)).toEqual({ ...range, type: 'expense', accountId: BCA, categoryId: FOOD });

    await press('Hapus filter Keluar');
    expect(queries.at(-1)).toEqual({ ...range, accountId: BCA, categoryId: FOOD });
    await press('Hapus filter Bulan ini');
    expect(queries.at(-1)).toEqual({ accountId: BCA, categoryId: FOOD });
    await press('Hapus filter BCA');
    expect(queries.at(-1)).toEqual({ categoryId: FOOD });
    expect(screen.getByRole('button', { name: 'Hapus filter Makan & minum' })).toBeOnTheScreen();
  });

  test('bulan lalu memakai tanggal pertama dan terakhirnya', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await pick('Bulan lalu');
    await press('Tampilkan');
    expect(queries.at(-1)).toEqual({ from: `${lastMonth}-01`, to: lastDay(lastMonth) });
  });

  test('tanggal pilihan sendiri selalu berurutan', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await pick('Pilih tanggal');
    await press(/^Sampai tanggal, /);
    await press('Bulan sebelumnya');
    await userEvent.press(screen.getByTestId(`${lastMonth}-10`));
    await press('Tampilkan');
    // Awal bulan ini lebih lambat dari tanggal akhir, jadi tanggal awal ikut mundur.
    expect(queries.at(-1)).toEqual({ from: `${lastMonth}-10`, to: `${lastMonth}-10` });
  });

  test('transfer tidak punya kategori, jadi filter kategorinya ikut hilang', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await press('Kategori, Semua');
    await press(/^Gaji/);
    await pick('Transfer');
    expect(screen.queryByRole('button', { name: /^Kategori/ })).toBeNull();
    await press('Tampilkan');
    expect(queries.at(-1)).toEqual({ type: 'transfer' });
  });

  test('menutup lembar tidak mengubah filter', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await pick('Masuk');
    await press('Akun, Semua');
    await press('Batal');
    expect(screen.getByRole('radio', { name: 'Masuk' })).toBeChecked();
    await press('Hapus filter');
    expect(queries).toHaveLength(1);
  });

  test('tidak ada yang cocok dibedakan dari belum ada transaksi', async () => {
    const { routes } = history(({ type }) => page(type ? [] : [item(1)]));
    await openHistory(routes);
    await screen.findByText('Belanja 1');
    await press('Filter');
    await pick('Penyesuaian');
    await press('Tampilkan');
    expect(await screen.findByText('Tidak ada transaksi yang cocok')).toBeOnTheScreen();
    expect(screen.queryByText('Belum ada transaksi')).toBeNull();
    await press('Hapus semua filter');
    expect(await screen.findByText('Belanja 1')).toBeOnTheScreen();
  });

  test('belum ada transaksi: ajakan mencatat', async () => {
    const { app } = await openHistory(history(() => page([])).routes);
    expect(await screen.findByText('Belum ada transaksi')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Filter' })).toBeNull();
    await press('Catat transaksi');
    expect(app.getPathname()).toBe('/transaction/new');
    await screen.findByLabelText('Nominal');
    await press('Kembali');
    expect(app.getPathname()).toBe('/transactions');
  });

  test('dari detail akun, riwayat langsung tersaring untuk akun itu', async () => {
    const { routes, queries } = history(() => page([item(1)]));
    await openApp(routes, { session: true, url: `/account/${BCA}` });
    await userEvent.press(await screen.findByRole('button', { name: 'Lihat semua transaksi' }));
    expect(await screen.findByRole('button', { name: 'Hapus filter BCA' })).toBeOnTheScreen();
    expect(queries.at(-1)).toEqual({ accountId: BCA });
  });

  test('gagal dimuat, lalu dicoba lagi', async () => {
    let isOnline = false;
    const { routes } = history(() => (isOnline ? page([item(1)]) : offline()));
    await openHistory(routes);
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    isOnline = true;
    await press('Coba lagi');
    expect(await screen.findByText('Belanja 1')).toBeOnTheScreen();
  });

  test('transaksi yang dihapus hilang dari riwayat', async () => {
    const items = [item(1, { txDate: addDays(today, -1) }), item(2)];
    const { routes } = history(() => page([...items]));
    routes['GET /transactions/transaksi-1'] = () => ok(items[0]);
    routes['DELETE /transactions/transaksi-1'] = () => {
      items.shift();
      return ok({});
    };
    const { app } = await openHistory(routes);
    await userEvent.press(await screen.findByRole('button', { name: /^Belanja 1/ }));
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus transaksi' }));
    await press('Hapus');
    expect(await screen.findByText('Belanja 2')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/transactions');
    expect(screen.queryByText('Belanja 1')).toBeNull();
  });
});
