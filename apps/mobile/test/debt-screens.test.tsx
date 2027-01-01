import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { Share } from 'react-native';
import { queryClient } from '../src/lib/query-client';
import { ANDI, BENSIN, debt, debtApi, MAKAN, PARKIR, partlyPaid, payment, SARI, SPLIT, split } from './debt-api';
import { offline } from './fake-api';
import { GOPAY, transaction } from './finance-api';
import { openApp, press, resetApp, type Routes } from './open-app';

jest.mock('../src/lib/date', () => ({
  ...jest.requireActual('../src/lib/date'),
  todayDate: () => '2026-12-20',
}));

const open = (routes: Routes, url: string) => openApp(routes, { session: true, url });
const button = (name: string | RegExp) => screen.findByRole('button', { name });
const header = (name: string) => screen.findByRole('header', { name });

const bensin = { ...partlyPaid, dueDate: '2026-12-24' };
const parkir = debt({ debtId: PARKIR, direction: 'payable', amount: '50000.00', note: 'Parkir', txDate: '2026-12-18' });
const makan = debt({ debtId: MAKAN, contactId: ANDI, amount: '100000.00', note: 'Makan malam', splitBillId: SPLIT, accountId: null });
const all = [bensin, parkir, makan];

let share: jest.SpyInstance;
beforeEach(async () => {
  share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => {
  queryClient.clear();
  share.mockRestore();
});

describe('Tab Uang', () => {
  test('menampilkan jumlah piutang dan utang, lalu membuka daftarnya', async () => {
    const { app } = await open(debtApi({ debts: all }), '/money');
    expect(await button('Utang, Rp50.000')).toBeOnTheScreen();
    await press('Piutang, Rp250.000');
    expect(app.getPathname()).toBe('/debts');
  });

  test('belum ada utang: penjelasan, bukan nol', async () => {
    await open(debtApi({ contactIds: [] }), '/money');
    expect(await screen.findByText(/^Belum ada utang atau piutang/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Piutang/ })).toBeNull();
  });

  test('utang-piutang yang gagal dimuat tidak menutupi saldo', async () => {
    let isOnline = false;
    const routes = debtApi({ debts: all });
    const contacts = routes['GET /contacts'];
    routes['GET /contacts'] = (...request) => (isOnline ? contacts(...request) : offline());
    await open(routes, '/money');
    expect(await screen.findByText('Utang-piutang belum bisa dimuat.')).toBeOnTheScreen();
    expect(screen.getByText('Rp12.180.500,50')).toBeOnTheScreen();
    isOnline = true;
    await press('Coba lagi');
    expect(await button('Piutang, Rp250.000')).toBeOnTheScreen();
  });
});

describe('Daftar utang-piutang', () => {
  test('ringkasan, jatuh tempo, dan sisa per teman', async () => {
    const { app } = await open(debtApi({ debts: all }), '/debts');
    expect(await screen.findByLabelText('Utang, Rp50.000')).toBeOnTheScreen();
    expect(screen.getByText('Rp250.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Selisih, Rp200.000')).toBeOnTheScreen();
    expect(await button('Bensin, Sari, jatuh tempo 24 Des, Rp150.000, piutang')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Andi, 1 catatan, Rp100.000, piutang' })).toBeOnTheScreen();
    // Piutang dan utang ke orang yang sama saling mengurangi.
    await press('Sari, 2 catatan, Rp100.000, piutang');
    expect(app.getPathname()).toBe(`/contact/${SARI}`);
  });

  test('yang lewat jatuh tempo ditulis, yang masih lama tidak ikut', async () => {
    const late = debt({ dueDate: '2026-12-17' });
    const today = debt({ debtId: PARKIR, note: 'Parkir', dueDate: '2026-12-20' });
    const far = debt({ debtId: MAKAN, note: 'Makan malam', dueDate: '2026-12-28' });
    await open(debtApi({ debts: [late, today, far] }), '/debts');
    expect(await button('Bensin, Sari, lewat jatuh tempo 17 Des, Rp200.000, piutang')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^Parkir, Sari, jatuh tempo hari ini, / })).toBeOnTheScreen();
    expect(screen.queryByText('Makan malam')).toBeNull();
  });

  test('teman yang sudah lunas tetap bisa dibuka', async () => {
    const paid = debt({ remaining: '0.00', hasPayments: true });
    await open(debtApi({ debts: [paid, makan] }), '/debts');
    expect(await button('Sari, Sudah lunas')).toBeOnTheScreen();
    expect(screen.queryByRole('header', { name: 'Segera jatuh tempo' })).toBeNull();
  });

  test('kosong', async () => {
    await open(debtApi({ contactIds: [] }), '/debts');
    expect(await header('Belum ada utang atau piutang')).toBeOnTheScreen();
  });

  test('gagal dimuat, lalu dicoba lagi', async () => {
    let isOnline = false;
    const routes = debtApi({ debts: all });
    const debts = routes['GET /debts'];
    routes['GET /debts'] = (...request) => (isOnline ? debts(...request) : offline());
    await open(routes, '/debts');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    isOnline = true;
    await press('Coba lagi');
    expect(await button(/^Bensin, Sari/)).toBeOnTheScreen();
  });
});

describe('Detail teman', () => {
  test('memisahkan yang belum dan sudah lunas', async () => {
    const paid = debt({ debtId: MAKAN, amount: '25000.00', remaining: '0.00', note: 'Kopi susu', txDate: '2026-12-01' });
    const { app } = await open(debtApi({ debts: [bensin, parkir, paid] }), `/contact/${SARI}`);
    expect(await header('Sari')).toBeOnTheScreen();
    expect(screen.getByText('Sari berutang padamu')).toBeOnTheScreen();
    expect(screen.getByText('Rp100.000')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Parkir, 18 Des, Rp50.000, utang' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kopi susu, 1 Des, Rp25.000, lunas' })).toBeOnTheScreen();
    await press(/^Bensin, /);
    expect(app.getPathname()).toBe(`/debt/${BENSIN}`);
  });

  test('saya yang berutang: tidak ada pesan penagihan', async () => {
    await open(debtApi({ debts: [parkir] }), `/contact/${SARI}`);
    expect(await screen.findByText('Kamu berutang ke Sari')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Kirim pesan penagihan' })).toBeNull();
  });

  test('pesan penagihan merinci semua piutangnya', async () => {
    const lunch = debt({ debtId: MAKAN, amount: '100000.00', note: null });
    await open(debtApi({ debts: [bensin, lunch, parkir] }), `/contact/${SARI}`);
    await userEvent.press(await button('Kirim pesan penagihan'));
    const { message } = share.mock.calls[0][0];
    expect(message).toContain('Sari');
    expect(message).toContain('Bensin: Rp150.000');
    expect(message).toContain('Pinjaman 15 Desember: Rp100.000');
    expect(message).toContain('Rp250.000');
    expect(message).not.toContain('Parkir');
  });
});

describe('Detail utang', () => {
  test('sisa, rincian, dan riwayat pembayaran', async () => {
    const payments = { [BENSIN]: [payment(), payment({ paymentId: 'ikhlas', kind: 'forgiven', accountId: null, amount: '1000.00' })] };
    const { app } = await open(debtApi({ debts: [bensin], payments }), `/debt/${BENSIN}`);
    expect(await header('Bensin')).toBeOnTheScreen();
    expect(screen.getByText('Sisa piutang')).toBeOnTheScreen();
    expect(screen.getByText('Rp150.000')).toBeOnTheScreen();
    expect(screen.getByText('Rp50.000 dari Rp200.000 sudah lunas')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tanggal, 15 Desember')).toBeOnTheScreen();
    expect(screen.getByLabelText('Jatuh tempo, 24 Desember')).toBeOnTheScreen();
    expect(screen.getByLabelText('Akun, BCA')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pelunasan, GoPay, 18 Des, +Rp50.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Diikhlaskan, 18 Des, Rp1.000')).toBeOnTheScreen();
    await press('Teman, Sari');
    expect(app.getPathname()).toBe(`/contact/${SARI}`);
  });

  test('pesan penagihan berisi nama, keperluan, dan sisa', async () => {
    await open(debtApi({ debts: [bensin] }), `/debt/${BENSIN}`);
    await userEvent.press(await button('Kirim pesan penagihan'));
    const { message } = share.mock.calls[0][0];
    expect(message).toMatch(/Sari.*Bensin.*Rp150\.000/s);
  });

  test('lewat jatuh tempo ditulis di rinciannya', async () => {
    await open(debtApi({ debts: [{ ...bensin, dueDate: '2026-12-17' }] }), `/debt/${BENSIN}`);
    expect(await screen.findByLabelText('Jatuh tempo, 17 Desember, sudah lewat')).toBeOnTheScreen();
  });

  test('utang saya: pembayaran mengurangi saldo, dan tidak ada penagihan', async () => {
    const payments = { [PARKIR]: [payment({ amount: '20000.00' })] };
    await open(debtApi({ debts: [{ ...parkir, remaining: '30000.00' }], payments }), `/debt/${PARKIR}`);
    expect(await screen.findByText('Sisa utang')).toBeOnTheScreen();
    expect(screen.getByLabelText('Pembayaran, GoPay, 18 Des, −Rp20.000')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Kirim pesan penagihan' })).toBeNull();
  });

  test('lunas', async () => {
    await open(debtApi({ debts: [{ ...bensin, remaining: '0.00', dueDate: '2026-12-17' }] }), `/debt/${BENSIN}`);
    expect(await screen.findByText('Piutang lunas')).toBeOnTheScreen();
    expect(screen.getByText('Rp200.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Jatuh tempo, 17 Desember')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Kirim pesan penagihan' })).toBeNull();
  });

  test('utang lama dan utang tanpa keperluan', async () => {
    await open(debtApi({ debts: [debt({ accountId: null, note: null })] }), `/debt/${BENSIN}`);
    expect(await header('Piutang')).toBeOnTheScreen();
    expect(screen.getByLabelText('Akun, Catatan lama')).toBeOnTheScreen();
    expect(screen.getByText('Belum ada pembayaran.')).toBeOnTheScreen();
  });

  test('utang dari split bill membuka split bill-nya', async () => {
    const { app } = await open(debtApi({ debts: [makan], splits: [split()] }), `/debt/${MAKAN}`);
    expect(await header('Makan malam')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Akun, /)).toBeNull();
    await press('Dari split bill, Lihat');
    expect(app.getPathname()).toBe(`/split/${SPLIT}`);
  });

  test('utang yang sudah dihapus', async () => {
    await open(debtApi({}), '/debt/hilang');
    expect(await screen.findByText('Utang tidak ditemukan')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Coba lagi' })).toBeNull();
  });
});

describe('Detail split bill', () => {
  test('saya yang bayar: siapa yang sudah dan belum lunas', async () => {
    const { app } = await open(debtApi({ debts: [makan], splits: [split()] }), `/split/${SPLIT}`);
    expect(await screen.findByLabelText('Dibayar oleh, Kamu, dari BCA')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kamu, Pembayar, Rp100.000')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sari, Lunas, Rp100.000' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Kategori, Makan & minum')).toBeOnTheScreen();
    await press('Andi, Belum lunas, Rp100.000, sisa');
    expect(app.getPathname()).toBe(`/debt/${MAKAN}`);
  });

  test('teman yang bayar: hanya bagian saya yang jadi utang', async () => {
    const paidBySari = split({
      payer: { contactId: SARI },
      shares: [
        { contactId: null, name: null, amount: '100000.00', debtId: BENSIN, remaining: '60000.00' },
        { contactId: ANDI, name: 'Andi', amount: '100000.00', debtId: null, remaining: null },
        { contactId: SARI, name: 'Sari', amount: '100000.00', debtId: null, remaining: null },
      ],
    });
    await open(debtApi({ splits: [paidBySari] }), `/split/${SPLIT}`);
    expect(await screen.findByLabelText('Dibayar oleh, Sari')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kamu, Sudah dibayar Rp40.000, Rp60.000, sisa' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Andi, Urusan Andi dan Sari, Rp100.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sari, Pembayar, Rp100.000')).toBeOnTheScreen();
  });
});

describe('Transaksi dari utang dan split bill', () => {
  const source = { type: 'debt', id: BENSIN } as const;
  const lent = transaction({ transactionId: 't1', type: 'debt_out', categoryId: null, note: 'Bensin', contactName: 'Sari', source });
  const paid = transaction({ transactionId: 't2', type: 'debt_in', accountId: GOPAY, categoryId: null, contactName: 'Sari', source });
  const forgiven = transaction({ transactionId: 't3', accountId: null, note: 'Bensin', contactName: 'Sari', source });
  const shared = transaction({
    transactionId: 't4', accountId: null, note: 'Makan malam', contactName: 'Sari', source: { type: 'split', id: SPLIT },
  });
  const advance = transaction({
    transactionId: 't5', type: 'debt_out', categoryId: null, note: 'Nonton', source: { type: 'split', id: SPLIT },
  });
  const transactions = [lent, paid, forgiven, shared, advance];
  const data = { debts: [bensin], splits: [split()], transactions };

  test.each(['/transactions', '/'])('tampil dengan nama teman dan keperluannya di %s', async (url) => {
    await open({ ...debtApi(data), 'GET /habits': () => ({ body: { success: true, data: [] } }) }, url);
    expect(await button('Bensin, Ke Sari, BCA, −Rp27.000')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Utang-piutang, Dari Sari, GoPay, +Rp27.000' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Bensin, Diikhlaskan untuk Sari, −Rp27.000' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Makan malam, Dibayar Sari, −Rp27.000' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Nonton, Talangan split bill, BCA, −Rp27.000' })).toBeOnTheScreen();
  });

  test('menekannya membuka utang atau split bill, bukan formulir transaksi', async () => {
    const { app } = await open(debtApi(data), '/transactions');
    await userEvent.press(await button(/^Bensin, Ke Sari/));
    expect(app.getPathname()).toBe(`/debt/${BENSIN}`);
    await userEvent.press(await button('Kembali'));
    await userEvent.press(await button(/^Makan malam/));
    expect(app.getPathname()).toBe(`/split/${SPLIT}`);
  });

  test('alamat transaksinya dialihkan ke utangnya', async () => {
    const { app } = await open(
      { ...debtApi(data), 'GET /transactions/t1': () => ({ body: { success: true, data: lent } }) },
      '/transaction/t1',
    );
    expect(await screen.findByText('Sisa piutang')).toBeOnTheScreen();
    expect(app.getPathname()).toBe(`/debt/${BENSIN}`);
  });

  test('riwayat bisa disaring untuk utang-piutang', async () => {
    const { server } = await open(debtApi(data), '/transactions');
    await userEvent.press(await button('Filter'));
    await userEvent.press(screen.getByRole('radio', { name: 'Utang-piutang' }));
    expect(screen.queryByRole('button', { name: /^Kategori/ })).toBeNull();
    await press('Tampilkan');
    expect(await button('Hapus filter Utang-piutang')).toBeOnTheScreen();
    expect(server.calls).toContain('GET /transactions?type=debt');
  });
});
