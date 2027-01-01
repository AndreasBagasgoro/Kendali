import { act, fireEvent, userEvent, waitFor } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import type { Split } from '../src/lib/debts';
import { queryClient } from '../src/lib/query-client';
import { ANDI, debtServer, loseFirstReply, NEW_FRIEND, resetNames, SARI, SPLIT, split } from './debt-api';
import { fail, ok } from './fake-api';
import { account, BCA, FOOD, GOPAY } from './finance-api';
import { openApp, press, resetApp, type, type Routes } from './open-app';

const TODAY = '2026-12-20';
jest.mock('../src/lib/date', () => ({
  ...jest.requireActual('../src/lib/date'),
  todayDate: () => '2026-12-20',
}));

const open = (routes: Routes, url: string) => openApp(routes, { session: true, url });
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const tap = async (name: string | RegExp) => userEvent.press(await button(name));
const pick = async (name: string) => userEvent.press(await screen.findByRole('radio', { name }));
const fill = (label: string, amount: string) => fireEvent.changeText(screen.getByLabelText(label), amount);
const saveButton = () => screen.getByRole('button', { name: 'Simpan split bill' });

const openNew = async (data: Parameters<typeof debtServer>[0] = {}) => {
  const server = debtServer(data);
  const { app } = await open(server.routes, '/split/new');
  await screen.findByLabelText('Total tagihan');
  return { ...server, app };
};
async function chooseFriends(...names: string[]) {
  await press('Pilih teman');
  for (const name of names) await press(new RegExp(`^${name}, `));
  await press('Selesai');
}
async function chooseCategory() {
  await press('Kategori, Pilih');
  await press(/^Makan & minum/);
}

beforeEach(async () => {
  resetNames();
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Tombol catat', () => {
  test.each([
    [/^Transaksi, /, '/transaction/new'],
    [/^Split bill, /, '/split/new'],
    [/^Utang-piutang, /, '/debt/new'],
  ])('membuka %s', async (name, path) => {
    const { app } = await open(debtServer({}).routes, '/habits');
    await tap('Catat');
    await press(name);
    expect(app.getPathname()).toBe(path);
    expect(screen.queryByRole('header', { name: 'Catat apa?' })).toBeNull();
  });

  test('transaksi paling atas, dan bisa dibatalkan', async () => {
    const { app } = await open(debtServer({}).routes, '/habits');
    await tap('Catat');
    const labels = screen.getAllByRole('button').map((item) => item.props.accessibilityLabel as string);
    const at = (start: string) => labels.findIndex((label) => label?.startsWith(start));
    expect(at('Transaksi, ')).toBeLessThan(at('Split bill, '));
    expect(at('Split bill, ')).toBeLessThan(at('Utang-piutang, '));
    await press('Batal');
    expect(app.getPathname()).toBe('/habits');
    expect(screen.queryByRole('header', { name: 'Catat apa?' })).toBeNull();
  });
});

describe('Buat split bill', () => {
  test('bagi rata bertiga cukup dengan total, teman, dan kategori', async () => {
    const { routes, sent } = debtServer({});
    const { app } = await open(routes, '/money');
    await tap('Catat');
    await press(/^Split bill, /);
    await screen.findByLabelText('Total tagihan');
    await type('Total tagihan', '100000');
    await chooseFriends('Sari', 'Andi');
    await chooseCategory();
    expect(screen.getByRole('button', { name: 'Keperluan, Makan & minum' })).toBeOnTheScreen();
    // Sisa pembagian ditanggung pembayar.
    expect(screen.getByLabelText('Kamu, Pembayar, Rp33.334')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sari, Berutang padamu, Rp33.333')).toBeOnTheScreen();
    expect(screen.getByText('Pengeluaranmu Rp33.334. Rp66.666 jadi piutang.')).toBeOnTheScreen();
    await press('Simpan split bill');

    await waitFor(() => expect(app.getPathname()).toBe('/money'));
    expect(sent).toEqual([
      {
        route: 'POST /splits',
        body: {
          title: 'Makan & minum', total: '100000', txDate: TODAY, categoryId: FOOD, payer: { accountId: BCA },
          shares: [
            { contactId: null, amount: '33334' },
            { contactId: SARI, amount: '33333' },
            { contactId: ANDI, amount: '33333' },
          ],
          clientRequestId: expect.any(String),
        },
      },
    ]);
  });

  test('mengubah total atau teman menghitung ulang bagi rata', async () => {
    await openNew();
    await fill('Total tagihan', '300000');
    await chooseFriends('Sari', 'Andi');
    expect(screen.getByLabelText('Andi, Berutang padamu, Rp100.000')).toBeOnTheScreen();
    await fill('Total tagihan', '600000');
    expect(screen.getByLabelText('Andi, Berutang padamu, Rp200.000')).toBeOnTheScreen();
    await chooseFriends('Andi');
    expect(screen.queryByLabelText(/^Andi, /)).toBeNull();
    expect(screen.getByLabelText('Sari, Berutang padamu, Rp300.000')).toBeOnTheScreen();
  });

  test('nominal per orang: selisihnya tampil dan Simpan ditahan sampai pas', async () => {
    const { sent } = await openNew();
    await fill('Total tagihan', '300000');
    await chooseFriends('Sari', 'Andi');
    await chooseCategory();
    await pick('Atur nominal');
    expect(screen.getByLabelText('Bagian Sari')).toHaveDisplayValue('Rp100.000');
    await fill('Bagianmu', '85000');
    expect(screen.getByText('Masih kurang Rp15.000 dari total tagihan.')).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
    await fill('Bagian Sari', '120000');
    expect(screen.getByText('Lebih Rp5.000 dari total tagihan.')).toBeOnTheScreen();
    await fill('Bagian Andi', '95000');
    expect(screen.queryByText(/dari total tagihan/)).toBeNull();
    expect(saveButton()).toBeEnabled();
    await press('Simpan split bill');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body.shares.map((share: { amount: string }) => share.amount)).toEqual(['85000', '120000', '95000']);
  });

  test('dibayar teman: tanpa akun, dan hanya bagian saya yang jadi utang', async () => {
    const { sent } = await openNew();
    await fill('Total tagihan', '300000');
    await chooseFriends('Andi');
    await press('Dibayar oleh, Saya');
    await press(/^Sari/);
    expect(screen.queryByRole('button', { name: /^Dari akun/ })).toBeNull();
    // Pembayar otomatis ikut dalam pembagian.
    expect(screen.getByLabelText('Sari, Pembayar, Rp100.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kamu, Berutang ke Sari, Rp100.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Andi, Urusan Andi dan Sari, Rp100.000')).toBeOnTheScreen();
    expect(
      screen.getByText('Pengeluaranmu Rp100.000, jadi utang ke Sari. Saldo akun tidak berubah.'),
    ).toBeOnTheScreen();
    await press('Keperluan, Tambah');
    await type('Keperluan', 'Nonton');
    await press('Selesai');
    await chooseCategory();
    await press('Simpan split bill');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ title: 'Nonton', payer: { contactId: SARI } });
  });

  test('pembayar yang dikeluarkan dari pembagian diganti saya lagi', async () => {
    await openNew();
    await press('Dibayar oleh, Saya');
    await press(/^Sari/);
    await chooseFriends('Sari', 'Andi');
    expect(screen.getByRole('button', { name: 'Dibayar oleh, Saya' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dari akun, BCA' })).toBeOnTheScreen();
  });

  test('saya tidak ikut: bagian 0 tidak butuh kategori', async () => {
    const { sent } = await openNew();
    await fill('Total tagihan', '50000');
    await chooseFriends('Sari');
    await pick('Atur nominal');
    await fill('Bagianmu', '0');
    await fill('Bagian Sari', '50000');
    expect(screen.queryByRole('button', { name: /^Kategori/ })).toBeNull();
    expect(screen.getByText('Rp50.000 jadi piutang. Tidak ada pengeluaranmu.')).toBeOnTheScreen();
    await press('Simpan split bill');
    expect(screen.getByText('Keperluan wajib diisi')).toBeOnTheScreen();
    await press('Keperluan, Tambah');
    await type('Keperluan', 'Tiket');
    await press('Selesai');
    await press('Simpan split bill');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ categoryId: null, shares: [{ contactId: null, amount: '0' }, { contactId: SARI }] });
  });

  test('isian yang kurang dijelaskan dan tidak dikirim', async () => {
    const { sent } = await openNew();
    await press('Simpan split bill');
    expect(screen.getByText('Nominal wajib diisi')).toBeOnTheScreen();
    expect(screen.getByText('Pilih minimal satu teman')).toBeOnTheScreen();
    expect(screen.getByText('Kategori wajib dipilih')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('total yang terlalu kecil untuk dibagi rata', async () => {
    const { sent } = await openNew();
    await fill('Total tagihan', '1');
    await chooseFriends('Sari');
    await chooseCategory();
    await press('Simpan split bill');
    expect(screen.getByText('Total terlalu kecil untuk dibagi rata')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('teman baru langsung ikut dalam pembagian', async () => {
    const { sent } = await openNew({ contactIds: [] });
    await fill('Total tagihan', '100000');
    await press('Pilih teman');
    await type('Cari atau tulis nama baru', 'Dewi');
    await press('Tambah Dewi, Teman baru');
    expect(await button('Dewi, Dipilih')).toBeOnTheScreen();
    expect(screen.getByLabelText('Cari atau tulis nama baru')).toHaveDisplayValue('');
    await press('Selesai');
    expect(screen.getByLabelText('Dewi, Berutang padamu, Rp50.000')).toBeOnTheScreen();
    await chooseCategory();
    await press('Simpan split bill');
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body.shares[1].contactId).toBe(NEW_FRIEND);
  });

  test('memilih teman lain selagi teman baru disimpan: keduanya ikut', async () => {
    const { routes } = await openNew();
    const save = routes['POST /contacts'];
    let finish = () => {};
    const isSaved = new Promise<void>((resolve) => {
      finish = resolve;
    });
    routes['POST /contacts'] = async (...request) => {
      await isSaved;
      return save(...request);
    };
    await fill('Total tagihan', '90000');
    await press('Pilih teman');
    await type('Cari atau tulis nama baru', 'Di');
    await press('Tambah Di, Teman baru');
    await press(/^Andi, /);
    await act(async () => finish());
    expect(await button('Di, Dipilih')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Andi, Dipilih' })).toBeOnTheScreen();
    await press('Selesai');
    expect(screen.getByLabelText('Andi, Berutang padamu, Rp30.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Di, Berutang padamu, Rp30.000')).toBeOnTheScreen();
  });

  test('belum punya akun: tetap bisa mencatat yang dibayar teman', async () => {
    const server = debtServer({});
    server.routes['GET /accounts'] = () => ok([account(BCA, 'BCA', 'bank', '0.00', true)]);
    await open(server.routes, '/split/new');
    await screen.findByLabelText('Total tagihan');
    await fill('Total tagihan', '100000');
    await chooseFriends('Sari');
    await chooseCategory();
    await press('Simpan split bill');
    expect(screen.getByText('Akun wajib dipilih')).toBeOnTheScreen();
    await press('Dibayar oleh, Saya');
    await press(/^Sari/);
    await press('Simpan split bill');
    await waitFor(() => expect(server.sent).toHaveLength(1));
  });

  test('balasan hilang lalu isian diubah: satu split bill dengan isi terakhir', async () => {
    const splits: Split[] = [];
    const { routes, sent, app } = await openNew({ splits });
    loseFirstReply(routes, 'POST /splits');
    await fill('Total tagihan', '100000');
    await chooseFriends('Sari');
    await chooseCategory();
    await press('Dari akun, BCA');
    await press(/^GoPay/);
    await press('Simpan split bill');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    await fill('Total tagihan', '80000');
    await press('Simpan split bill');
    await waitFor(() => expect(app.getPathname()).not.toBe('/split/new'));
    expect(splits.map((item) => [item.total, item.payer])).toEqual([['80000', { accountId: GOPAY }]]);
    const codes = sent.filter(({ route }) => route === 'POST /splits').map(({ body }) => body.clientRequestId);
    expect(new Set(codes).size).toBe(1);
  });
});

describe('Ubah dan hapus split bill', () => {
  const unpaid = split({ hasPayments: false });

  test('isian lama tampil, dan perubahannya tersimpan', async () => {
    const { routes, sent } = debtServer({ splits: [unpaid] });
    const { app } = await open(routes, `/split/${SPLIT}`);
    await tap('Ubah split bill');
    expect(await screen.findByLabelText('Total tagihan')).toHaveDisplayValue('Rp300.000');
    expect(screen.getByRole('radio', { name: 'Bagi rata' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Keperluan, Makan malam' })).toBeOnTheScreen();
    await fill('Total tagihan', '360000');
    await press('Simpan split bill');
    expect(await screen.findByText('Rp360.000')).toBeOnTheScreen();
    expect(app.getPathname()).toBe(`/split/${SPLIT}`);
    expect(sent).toHaveLength(1);
    expect(sent[0].route).toBe(`PUT /splits/${SPLIT}`);
    expect(sent[0].body).not.toHaveProperty('clientRequestId');
    expect(sent[0].body.shares).toEqual([
      { contactId: null, amount: '120000' },
      { contactId: ANDI, amount: '120000' },
      { contactId: SARI, amount: '120000' },
    ]);
  });

  test('pembagian yang tidak rata dibuka sebagai nominal per orang', async () => {
    const [mine, andi, sari] = unpaid.shares;
    const shares = [{ ...mine, amount: '0.00' }, { ...andi, amount: '120000.00' }, { ...sari, amount: '180000.00' }];
    const { routes } = debtServer({ splits: [{ ...unpaid, categoryId: null, shares }] });
    await open(routes, `/split/${SPLIT}/edit`);
    expect(await screen.findByLabelText('Bagian Andi')).toHaveDisplayValue('Rp120.000');
    expect(screen.queryByRole('button', { name: /^Kategori/ })).toBeNull();
  });

  test('sudah ada pelunasan: tidak bisa diubah atau dihapus, dengan alasannya', async () => {
    const { routes } = debtServer({ splits: [split()] });
    await open(routes, `/split/${SPLIT}`);
    expect(await screen.findByText(/^Sudah ada yang membayar/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Ubah split bill' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hapus split bill' })).toBeNull();
  });

  test('ditolak server karena baru saja dibayar: dijelaskan', async () => {
    const { routes } = debtServer({ splits: [unpaid] });
    const refuse = () => fail(409, 'SPLIT_HAS_PAYMENTS', 'Split bill ini sudah punya pembayaran. Hapus dulu pembayarannya');
    routes[`DELETE /splits/${SPLIT}`] = refuse;
    routes[`PUT /splits/${SPLIT}`] = refuse;
    await open(routes, `/split/${SPLIT}`);
    await tap('Hapus split bill');
    await press('Hapus');
    expect(await screen.findByText(/sudah punya pembayaran/)).toBeOnTheScreen();
    await press('Ubah split bill');
    await screen.findByLabelText('Total tagihan');
    await press('Simpan split bill');
    expect((await screen.findAllByText(/sudah punya pembayaran/)).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Total tagihan')).toHaveDisplayValue('Rp300.000');
  });

  test('menghapus meminta konfirmasi', async () => {
    const { routes, sent } = debtServer({ splits: [unpaid] });
    const { app } = await open(routes, `/split/${SPLIT}`);
    await tap('Hapus split bill');
    expect(screen.getByRole('header', { name: 'Hapus split bill ini?' })).toBeOnTheScreen();
    expect(sent).toEqual([]);
    await press('Hapus');
    await waitFor(() => expect(app.getPathname()).not.toBe(`/split/${SPLIT}`));
    expect(sent.map(({ route }) => route)).toEqual([`DELETE /splits/${SPLIT}`]);
  });
});

test('daftar utang-piutang yang kosong menawarkan split bill', async () => {
  const { app } = await open(debtServer({ contactIds: [] }).routes, '/debts');
  await tap('Buat split bill');
  expect(app.getPathname()).toBe('/split/new');
});
