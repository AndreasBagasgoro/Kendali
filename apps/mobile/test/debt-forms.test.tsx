import { userEvent, waitFor } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import {
  ANDI, BENSIN, debt, debtServer, MAKAN, NEW_FRIEND, PARKIR, partlyPaid, payment, resetNames, SARI, SPLIT,
} from './debt-api';
import { fail, offline, ok } from './fake-api';
import { account, BCA, category, FOOD, food, GOPAY, salary } from './finance-api';

import { openApp, press, resetApp, type, type Routes } from './open-app';

const TODAY = '2026-12-20';
jest.mock('../src/lib/date', () => ({
  ...jest.requireActual('../src/lib/date'),
  todayDate: () => '2026-12-20',
}));

const open = (routes: Routes, url: string) => openApp(routes, { session: true, url });
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const tap = async (name: string | RegExp) => userEvent.press(await button(name));
const pickDate = (date: string) => userEvent.press(screen.getByTestId(date));

const OTHER = 'cccccccc-0000-4000-8000-000000000003';
const GIFT = 'cccccccc-0000-4000-8000-000000000004';
const withOther = (routes: Routes) => {
  routes['GET /categories'] = () =>
    ok([salary, food, category(OTHER, 'Lainnya', 'expense', 'other'), category(GIFT, 'Lainnya', 'income', 'other')]);
};
/** Server menyimpan, tetapi balasan pertamanya hilang. */
function loseFirstReply(routes: Routes, route: string) {
  const save = routes[route];
  let isLost = false;
  routes[route] = async (...request) => {
    const reply = await save(...request);
    if (isLost) return reply;
    isLost = true;
    return offline();
  };
}
const bodies = (sent: { route: string; body: any }[], route: string) =>
  sent.filter((item) => item.route === route).map((item) => item.body);

beforeEach(async () => {
  resetNames();
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Catat utang', () => {
  test('piutang dari akun, dengan keperluan dan jatuh tempo', async () => {
    const { routes, sent } = debtServer({});
    const { app } = await open(routes, '/debts');
    await tap('Catat utang-piutang');
    await screen.findByLabelText('Nominal');
    await type('Nominal', '200000');
    await press('Teman, Pilih');
    await press(/^Sari/);
    await press('Keperluan, Tambah');
    await type('Keperluan', 'Bensin');
    await press('Selesai');
    await press('Jatuh tempo, Tidak ada');
    await pickDate('2026-12-24');
    expect(screen.getByRole('button', { name: 'Jatuh tempo, 24 Desember' })).toBeOnTheScreen();
    expect(
      screen.getByText('Saldo BCA berkurang Rp200.000. Ini tidak dihitung sebagai pengeluaran.'),
    ).toBeOnTheScreen();
    await press('Simpan');

    expect(await button('Bensin, Sari, jatuh tempo 24 Des, Rp200.000, piutang')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/debts');
    expect(sent).toEqual([
      {
        route: 'POST /debts',
        body: {
          direction: 'receivable', contactId: SARI, amount: '200000', txDate: TODAY, accountId: BCA,
          dueDate: '2026-12-24', note: 'Bensin', clientRequestId: expect.any(String),
        },
      },
    ]);
  });

  test('saya meminjam: saldo bertambah', async () => {
    const { routes, sent } = debtServer({});
    await open(routes, '/debt/new');
    await userEvent.press(await screen.findByRole('radio', { name: 'Saya meminjam' }));
    await type('Nominal', '50000');
    await press('Teman, Pilih');
    await press(/^Andi/);
    await press('Ke akun, BCA');
    await press(/^GoPay/);
    expect(
      screen.getByText('Saldo GoPay bertambah Rp50.000. Ini tidak dihitung sebagai pemasukan.'),
    ).toBeOnTheScreen();
    await press('Simpan');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ direction: 'payable', contactId: ANDI, accountId: GOPAY, note: null, dueDate: null });
  });

  test('utang lama tidak meminta akun, dan akunnya kembali bila dibatalkan', async () => {
    const { routes, sent } = debtServer({});
    await open(routes, '/debt/new');
    await screen.findByLabelText('Nominal');
    const toggle = screen.getByRole('switch', { name: /^Catatan lama/ });
    await userEvent.press(toggle);
    expect(screen.getByRole('switch', { name: /^Catatan lama/ })).toBeChecked();
    expect(screen.queryByRole('button', { name: /^Dari akun/ })).toBeNull();
    expect(screen.getByText(/^Saldo akun tidak berubah/)).toBeOnTheScreen();
    await userEvent.press(toggle);
    expect(screen.getByRole('button', { name: 'Dari akun, BCA' })).toBeOnTheScreen();
    await userEvent.press(toggle);
    await type('Nominal', '1500000');
    await press('Teman, Pilih');
    await press(/^Sari/);
    await press('Simpan');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ accountId: null });
  });

  test('belum punya akun: tetap bisa mencatat utang lama', async () => {
    const { routes } = debtServer({});
    routes['GET /accounts'] = () => ok([account(BCA, 'BCA', 'bank', '0.00', true)]);
    await open(routes, '/debt/new');
    expect(await screen.findByRole('switch', { name: /^Catatan lama/ })).toBeChecked();
  });

  test('isian yang kurang dijelaskan dan tidak dikirim', async () => {
    const { routes, sent } = debtServer({});
    await open(routes, '/debt/new');
    await screen.findByLabelText('Nominal');
    await press('Simpan');
    expect(screen.getByText('Nominal wajib diisi')).toBeOnTheScreen();
    expect(screen.getByText('Teman wajib dipilih')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('jatuh tempo tidak bisa sebelum tanggal utang, dan bisa dihapus lagi', async () => {
    const { routes } = debtServer({});
    await open(routes, '/debt/new');
    await tap('Jatuh tempo, Tidak ada');
    expect(screen.getByTestId('2026-12-19')).toBeDisabled();
    await press('Bulan berikutnya');
    await pickDate('2027-01-04');
    await press('Jatuh tempo, 4 Januari 2027');
    await press('Tanpa jatuh tempo');
    expect(screen.getByRole('button', { name: 'Jatuh tempo, Tidak ada' })).toBeOnTheScreen();
  });

  test('balasan hilang: kiriman ulang memakai kode yang sama, dan isian yang diubah tetap berlaku', async () => {
    const debts: ReturnType<typeof debt>[] = [];
    const { routes, sent } = debtServer({ debts });
    loseFirstReply(routes, 'POST /debts');
    const { app } = await open(routes, '/debts');
    await tap('Catat utang-piutang');
    await screen.findByLabelText('Nominal');
    await type('Nominal', '2000');
    await press('Teman, Pilih');
    await press(/^Sari/);
    await press('Simpan');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    await type('Nominal', '5');
    await press('Simpan');
    await waitFor(() => expect(app.getPathname()).toBe('/debts'));
    const codes = bodies(sent, 'POST /debts').map((body) => body.clientRequestId);
    expect(new Set(codes).size).toBe(1);
    expect(debts.map((item) => item.amount)).toEqual(['20005']);
  });
});

describe('Pilih teman', () => {
  const openPicker = async (data: Parameters<typeof debtServer>[0] = {}) => {
    const server = debtServer(data);
    await open(server.routes, '/debt/new');
    await screen.findByLabelText('Nominal');
    await type('Nominal', '200000');
    await press('Teman, Pilih');
    return server;
  };
  const NAME = 'Cari atau tulis nama baru';

  test('teman baru ditambah tanpa meninggalkan formulir', async () => {
    const { sent } = await openPicker();
    await type(NAME, ' Dewi ');
    expect(screen.queryByRole('button', { name: /^Sari/ })).toBeNull();
    await press('Tambah Dewi, Teman baru');
    expect(await button('Teman, Dewi')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp200.000');
    expect(sent).toEqual([{ route: 'POST /contacts', body: { name: 'Dewi' } }]);
    await press('Simpan');
    await waitFor(() => expect(sent.at(-1)!.body).toMatchObject({ contactId: NEW_FRIEND }));
  });

  test('nama yang sudah ada tidak ditawarkan lagi sebagai teman baru', async () => {
    const { sent } = await openPicker();
    await type(NAME, 'SARI');
    expect(screen.queryByRole('button', { name: /^Tambah/ })).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: /^Sari/ }));
    expect(screen.getByRole('button', { name: 'Teman, Sari' })).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('nama yang baru saja dibuat di perangkat lain langsung terpilih', async () => {
    const { routes } = await openPicker({ contactIds: [SARI] });
    const known = routes['GET /contacts'];
    routes['POST /contacts'] = () => fail(409, 'CONTACT_EXISTS', 'Teman dengan nama ini sudah ada');
    routes['GET /contacts'] = async (...request) => {
      const { body } = (await known(...request)) as { body: { data: object[] } };
      return ok([...body.data, { contactId: ANDI, name: 'Andi', receivable: '0.00', payable: '0.00', isUsed: false }]);
    };
    await type(NAME, 'andi');
    await press('Tambah andi, Teman baru');
    expect(await button('Teman, Andi')).toBeOnTheScreen();
  });

  test('gagal menambah: nama yang ditulis tidak hilang', async () => {
    const { routes } = await openPicker();
    routes['POST /contacts'] = () => offline();
    await type(NAME, 'Dewi');
    await press('Tambah Dewi, Teman baru');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    expect(screen.getByLabelText(NAME)).toHaveDisplayValue('Dewi');
  });
});

describe('Pelunasan', () => {
  const openDebt = async (item: ReturnType<typeof debt> = partlyPaid, payments = { [BENSIN]: [payment()] }) => {
    const server = debtServer({ debts: [item], payments });
    withOther(server.routes);
    await open(server.routes, `/debt/${item.debtId}`);
    return server;
  };
  const PAY = `POST /debts/${BENSIN}/payments`;

  test('nominal terisi sisa, dan bisa dicicil', async () => {
    const { sent } = await openDebt();
    await tap('Terima pelunasan');
    expect(screen.getByText('Sisa piutang Sari Rp150.000. Boleh dicicil.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp150.000');
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '100000');
    await press('Masuk ke, BCA');
    await press(/^GoPay/);
    await press('Tanggal, Hari ini');
    expect(screen.getByTestId('2026-12-14')).toBeDisabled();
    await pickDate('2026-12-19');
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp100.000');
    await press('Simpan pelunasan');
    expect(await screen.findByText('Rp150.000 dari Rp200.000 sudah lunas')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Simpan pelunasan' })).toBeNull();
    expect(bodies(sent, PAY)).toEqual([
      { kind: 'payment', amount: '100000', accountId: GOPAY, txDate: '2026-12-19', clientRequestId: expect.any(String) },
    ]);
  });

  test('lunas: tombol pelunasan hilang', async () => {
    await openDebt();
    await tap('Terima pelunasan');
    await press('Simpan pelunasan');
    expect(await screen.findByText('Piutang lunas')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Terima pelunasan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ikhlaskan sisa' })).toBeNull();
  });

  test('melebihi sisa dijelaskan tanpa menghapus isian', async () => {
    const { sent } = await openDebt();
    await tap('Terima pelunasan');
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '200000');
    await press('Simpan pelunasan');
    expect(screen.getByText('Melebihi sisa. Paling banyak Rp150.000.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp200.000');
    expect(sent).toEqual([]);
  });

  test('penolakan server tampil di kolomnya', async () => {
    const { routes } = await openDebt();
    routes[PAY] = () => fail(400, 'PAYMENT_TOO_LARGE', 'Nominal melebihi sisa utang. Sisanya Rp95.000');
    await tap('Terima pelunasan');
    await press('Simpan pelunasan');
    expect(await screen.findByText('Nominal melebihi sisa utang. Sisanya Rp95.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp150.000');
  });

  test('membayar utang saya', async () => {
    const parkir = debt({ debtId: PARKIR, direction: 'payable', amount: '50000.00', note: 'Parkir' });
    const { sent } = await openDebt(parkir, {});
    await tap('Bayar utang');
    expect(screen.getByText('Sisa utangmu ke Sari Rp50.000. Boleh dicicil.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Dari akun, BCA' })).toBeOnTheScreen();
    await press('Simpan pembayaran');
    expect(await screen.findByText('Utang lunas')).toBeOnTheScreen();
    expect(sent).toHaveLength(1);
  });

  test('balasan hilang lalu dikirim ulang: tercatat sekali', async () => {
    const payments = { [BENSIN]: [payment()] };
    const { routes, sent } = await openDebt(partlyPaid, payments);
    loseFirstReply(routes, PAY);
    await tap('Terima pelunasan');
    await press('Simpan pelunasan');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    await press('Simpan pelunasan');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Simpan pelunasan' })).toBeNull());
    expect(new Set(bodies(sent, PAY).map((body) => body.clientRequestId)).size).toBe(1);
    expect(payments[BENSIN]).toHaveLength(2);
  });

  test('balasan hilang lalu nominalnya diubah: hanya nominal terakhir yang berlaku', async () => {
    const payments = { [BENSIN]: [payment()] };
    const { routes } = await openDebt(partlyPaid, payments);
    loseFirstReply(routes, PAY);
    await tap('Terima pelunasan');
    await press('Simpan pelunasan');
    await screen.findByText(/Tidak bisa terhubung ke server/);
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '30000');
    await press('Simpan pelunasan');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Simpan pelunasan' })).toBeNull());
    expect(payments[BENSIN].map((item) => item.amount)).toEqual(['50000.00', '30000']);
  });

  test('balasan hilang, lembar ditutup, lalu cicilan berikutnya: keduanya tercatat', async () => {
    const payments = { [BENSIN]: [payment()] };
    const { routes } = await openDebt(partlyPaid, payments);
    loseFirstReply(routes, PAY);
    await tap('Terima pelunasan');
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '50000');
    await press('Simpan pelunasan');
    await screen.findByText(/Tidak bisa terhubung ke server/);
    await press('Batal');
    // Pelunasan pertama ternyata tersimpan dan sudah tampil di riwayat.
    expect(await screen.findByText('Rp100.000 dari Rp200.000 sudah lunas')).toBeOnTheScreen();
    await press('Terima pelunasan');
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '50000');
    await press('Simpan pelunasan');
    expect(await screen.findByText('Rp150.000 dari Rp200.000 sudah lunas')).toBeOnTheScreen();
    expect(payments[BENSIN]).toHaveLength(3);
  });

  test('akun yang diarsipkan tidak ditawarkan', async () => {
    const { routes } = debtServer({ debts: [partlyPaid], payments: { [BENSIN]: [payment()] } });
    routes['GET /accounts'] = () =>
      ok([account(BCA, 'BCA', 'bank', '0.00', true), account(GOPAY, 'GoPay', 'ewallet', '0.00')]);
    await open(routes, `/debt/${BENSIN}`);
    await tap('Terima pelunasan');
    expect(screen.getByRole('button', { name: 'Masuk ke, GoPay' })).toBeOnTheScreen();
  });

  test('mengikhlaskan meminta konfirmasi dan kategori', async () => {
    const { sent } = await openDebt();
    await tap('Ikhlaskan sisa');
    expect(screen.getByRole('header', { name: 'Ikhlaskan Rp150.000?' })).toBeOnTheScreen();
    expect(screen.getByText(/dicatat sebagai pengeluaranmu/)).toBeOnTheScreen();
    await press('Batal');
    expect(sent).toEqual([]);
    await press('Ikhlaskan sisa');
    await press('Kategori, Lainnya');
    expect(screen.queryByRole('button', { name: /^Gaji/ })).toBeNull();
    await press(/^Makan & minum/);
    await press('Ikhlaskan');
    expect(await screen.findByText('Piutang lunas')).toBeOnTheScreen();
    expect(bodies(sent, PAY)).toEqual([
      { kind: 'forgiven', amount: '150000.00', categoryId: FOOD, txDate: TODAY, clientRequestId: expect.any(String) },
    ]);
  });

  test('utang saya yang diikhlaskan menjadi pemasukan', async () => {
    const parkir = debt({ debtId: PARKIR, direction: 'payable', amount: '50000.00', note: 'Parkir' });
    const { sent } = await openDebt(parkir, {});
    await tap('Diikhlaskan Sari');
    expect(screen.getByText(/dicatat sebagai pemasukan/)).toBeOnTheScreen();
    await press('Tandai lunas');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ kind: 'forgiven', categoryId: GIFT });
  });

  test('menghapus pembayaran mengembalikan sisanya', async () => {
    const { sent } = await openDebt();
    await tap('Pelunasan, GoPay, 18 Des, +Rp50.000');
    expect(screen.getByRole('header', { name: 'Hapus pelunasan Rp50.000?' })).toBeOnTheScreen();
    expect(
      screen.getByText('Saldo GoPay berkurang Rp50.000 dan sisanya menjadi Rp200.000.'),
    ).toBeOnTheScreen();
    await press('Hapus');
    expect(await screen.findByText('Belum ada pembayaran.')).toBeOnTheScreen();
    expect(screen.getByText('Rp200.000')).toBeOnTheScreen();
    expect(sent.map(({ route }) => route)).toEqual([`DELETE /debts/${BENSIN}/payments/${payment().paymentId}`]);
  });
});

describe('Ubah dan hapus utang', () => {
  test('sebelum ada pembayaran semua bisa diubah, kecuali arahnya', async () => {
    const { routes, sent } = debtServer({ debts: [debt()] });
    await open(routes, `/debt/${BENSIN}`);
    await tap('Ubah');
    expect(await screen.findByLabelText('Nominal')).toHaveDisplayValue('Rp200.000');
    expect(screen.queryByRole('radio', { name: 'Saya meminjam' })).toBeNull();
    await press('Teman, Sari');
    await press(/^Andi/);
    await press('Simpan');
    expect(await screen.findByLabelText('Teman, Andi')).toBeOnTheScreen();
    expect(sent).toEqual([
      {
        route: `PUT /debts/${BENSIN}`,
        body: { contactId: ANDI, amount: '200000.00', txDate: '2026-12-15', accountId: BCA, dueDate: null, note: 'Bensin' },
      },
    ]);
  });

  test('setelah ada pembayaran, isian yang terkunci dijelaskan', async () => {
    const { routes, sent } = debtServer({ debts: [partlyPaid], payments: { [BENSIN]: [payment()] } });
    await open(routes, `/debt/${BENSIN}/edit`);
    expect(await screen.findByText(/terkunci karena sudah ada pembayaran/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Nominal')).toBeNull();
    for (const name of [/^Teman/, /^Tanggal/, /^Dari akun/]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.queryByRole('switch')).toBeNull();
    await press('Keperluan, Bensin');
    await type('Keperluan', ' motor');
    await press('Selesai');
    await press('Simpan');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ note: 'Bensin motor', amount: '200000.00', accountId: BCA });
  });

  test('utang dari split bill: hanya jatuh temponya', async () => {
    const makan = debt({ debtId: MAKAN, note: 'Makan malam', splitBillId: SPLIT, accountId: null });
    const { routes, sent } = debtServer({ debts: [makan] });
    await open(routes, `/debt/${MAKAN}`);
    expect(await button('Ubah')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hapus' })).toBeNull();
    await press('Ubah');
    expect(await screen.findByText(/dari split bill/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Keperluan/ })).toBeNull();
    await press('Jatuh tempo, Tidak ada');
    await pickDate('2026-12-24');
    await press('Simpan');
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ dueDate: '2026-12-24', note: 'Makan malam', accountId: null });
  });

  test('menghapus utang tanpa pembayaran', async () => {
    const { routes } = debtServer({ debts: [debt(), debt({ debtId: PARKIR, note: 'Parkir' })] });
    const { app } = await open(routes, `/contact/${SARI}`);
    await tap(/^Bensin/);
    await tap('Hapus');
    expect(screen.getByRole('header', { name: 'Hapus catatan ini?' })).toBeOnTheScreen();
    await userEvent.press(screen.getAllByRole('button', { name: 'Hapus' }).at(-1)!);
    await waitFor(() => expect(app.getPathname()).toBe(`/contact/${SARI}`));
    expect(await button(/^Parkir/)).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByText('Bensin')).toBeNull());
  });

  test('yang sudah punya pembayaran tidak bisa dihapus', async () => {
    const { routes } = debtServer({ debts: [partlyPaid], payments: { [BENSIN]: [payment()] } });
    await open(routes, `/debt/${BENSIN}`);
    expect(await button('Ubah')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hapus' })).toBeNull();
  });
});

describe('Kelola teman', () => {
  test('mengubah nama; nama ganda dijelaskan', async () => {
    const { routes } = debtServer({ debts: [debt()] });
    await open(routes, `/contact/${SARI}`);
    await tap('Ubah nama');
    await userEvent.clear(screen.getByLabelText('Nama'));
    await type('Nama', 'Andi');
    await press('Simpan');
    expect(await screen.findByText('Teman dengan nama ini sudah ada')).toBeOnTheScreen();
    await type('Nama', 'ni');
    await press('Simpan');
    expect(await screen.findByRole('header', { name: 'Andini' })).toBeOnTheScreen();
  });

  test('teman tanpa catatan bisa dihapus, yang punya catatan tidak', async () => {
    const { routes, sent } = debtServer({ debts: [debt()] });
    const { app } = await open(routes, '/debts');
    await tap(/^Sari/);
    await button('Ubah nama');
    expect(screen.queryByRole('button', { name: 'Hapus teman' })).toBeNull();
    await press('Kembali');
    await tap(/^Andi/);
    await tap('Hapus teman');
    await press('Hapus');
    await waitFor(() => expect(app.getPathname()).toBe('/debts'));
    expect(sent.at(-1)!.route).toBe(`DELETE /contacts/${ANDI}`);
    await waitFor(() => expect(screen.queryByText('Andi')).toBeNull());
  });
});

test('tab Uang yang masih kosong menawarkan catatan pertama', async () => {
  const { routes } = debtServer({ contactIds: [] });
  const { app } = await open(routes, '/money');
  await tap('Catat utang-piutang');
  expect(app.getPathname()).toBe('/debt/new');
});
