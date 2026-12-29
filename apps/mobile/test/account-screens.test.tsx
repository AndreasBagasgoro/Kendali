import { act, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { todayDate } from '../src/lib/date';
import { refreshFinance } from '../src/lib/finance';
import { queryClient } from '../src/lib/query-client';
import { fail, offline, ok } from './fake-api';
import { openApp, press, resetApp, type, type Routes } from './open-app';

const BCA = 'aaaaaaaa-0000-4000-8000-000000000001';
const GOPAY = 'aaaaaaaa-0000-4000-8000-000000000002';
const FOOD = 'cccccccc-0000-4000-8000-000000000001';

const account = (accountId: string, name: string, type: string, currentBalance: string, isArchived = false) => ({
  accountId,
  name,
  type,
  initialBalance: '0.00',
  currentBalance,
  currency: 'IDR',
  isArchived,
});
const bca = account(BCA, 'BCA', 'bank', '11750000.00');
const gopay = account(GOPAY, 'GoPay', 'ewallet', '430500.50');

const transaction = (data: object) => ({
  transactionId: 'dddddddd-0000-4000-8000-000000000001',
  type: 'expense',
  accountId: BCA,
  counterpartAccountId: null,
  categoryId: FOOD,
  amount: '27000.00',
  feeAmount: '0.00',
  note: null,
  txDate: todayDate('Asia/Jakarta'),
  ...data,
});

/** Server palsu yang mengingat akun, supaya layar diuji sampai data barunya tampil. */
function financeApi(accounts: ReturnType<typeof account>[], transactions: object[] = []) {
  const find = (id: string) => accounts.findIndex(({ accountId }) => accountId === id);
  const change = (id: string, data: object) => {
    accounts[find(id)] = { ...accounts[find(id)], ...data };
    return ok(accounts[find(id)]);
  };
  const routes: Routes = {
    'GET /accounts': () => ok([...accounts]),
    'GET /categories': () =>
      ok([{ categoryId: FOOD, name: 'Makan & minum', type: 'expense', icon: 'food', color: null, isDefault: true }]),
    'GET /transactions': () => ok({ items: transactions, nextCursor: null }),
    'GET /transactions/summary': () => ok({ income: '8500000.00', expense: '3275000.00', adjustment: '0.00' }),
    'POST /accounts': (body) => {
      accounts.push(account(GOPAY, body.name, body.type, body.initialBalance));
      return ok(accounts.at(-1));
    },
    [`PATCH /accounts/${BCA}`]: (body) => change(BCA, body),
    [`DELETE /accounts/${BCA}`]: () => {
      accounts.splice(find(BCA), 1);
      return ok({ message: 'Akun dihapus' });
    },
    [`POST /accounts/${BCA}/adjust`]: (body) => change(BCA, { currentBalance: body.actualBalance }),
  };
  return routes;
}

const openMoney = (routes: Routes) => openApp(routes, { session: true, url: '/money' });
const openBca = async (routes: Routes) => {
  const opened = await openMoney(routes);
  await userEvent.press(await screen.findByRole('button', { name: /^BCA, Bank/ }));
  await screen.findByRole('header', { name: 'BCA' });
  return opened;
};

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Uang', () => {
  test('tab Uang menampilkan total, ringkasan bulan ini, akun, dan transaksi terakhir', async () => {
    const { app, server } = await openApp(
      financeApi([bca, gopay], [transaction({ note: 'Makan siang' })]),
      { session: true },
    );
    await userEvent.press(await screen.findByRole('tab', { name: 'Uang' }));
    expect(app.getPathname()).toBe('/money');
    expect(await screen.findByText('Rp12.180.500,50')).toBeOnTheScreen();
    expect(screen.getByText('Rp8.500.000')).toBeOnTheScreen();
    expect(screen.getByText('Rp3.275.000')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'GoPay, Dompet digital, Rp430.500,50' })).toBeOnTheScreen();
    expect(screen.getByLabelText('Makan siang, BCA, −Rp27.000')).toBeOnTheScreen();

    const today = todayDate('Asia/Jakarta');
    expect(server.calls).toContain(`GET /transactions/summary?from=${today.slice(0, 8)}01&to=${today}`);
  });

  test('pengguna tanpa akun diajak membuat akun pertama', async () => {
    const { app } = await openMoney(financeApi([]));
    expect(await screen.findByText('Mulai dengan akun pertamamu')).toBeOnTheScreen();
    expect(screen.queryByText('Masuk bulan ini')).toBeNull();

    await press('Tambah akun');
    await type('Nama akun', 'Dompet');
    await press('Simpan akun');
    expect(await screen.findByRole('button', { name: 'Dompet, Bank, Rp0' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/money');
  });

  test('akun arsip tidak ikut dijumlahkan dan bisa dipulihkan', async () => {
    await openMoney(financeApi([gopay, { ...bca, isArchived: true }]));
    expect(await screen.findByRole('button', { name: 'Akun diarsipkan, 1' })).toBeOnTheScreen();
    expect(screen.getAllByText('Rp430.500,50')).toHaveLength(2); // Total dan baris GoPay.
    expect(screen.queryByText('BCA')).toBeNull();

    await press('Akun diarsipkan, 1');
    await press('Pulihkan BCA');
    expect(await screen.findByText('Tidak ada akun yang diarsipkan.')).toBeOnTheScreen();
    await press('Kembali');
    expect(await screen.findByRole('button', { name: /^BCA, Bank/ })).toBeOnTheScreen();
  });

  test('tanpa internet bisa dicoba lagi', async () => {
    const routes = financeApi([bca]);
    const load = routes['GET /accounts'];
    let isOnline = false;
    routes['GET /accounts'] = (body, headers) => (isOnline ? load(body, headers) : offline());
    await openMoney(routes);
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();
    expect(screen.queryByText('Mulai dengan akun pertamamu')).toBeNull();

    isOnline = true;
    await press('Coba lagi');
    expect(await screen.findByRole('button', { name: /^BCA, Bank/ })).toBeOnTheScreen();
  });

  test('jenis transaksi dibedakan dari nama, tanda, dan keterangannya', async () => {
    const id = (n: number) => ({ transactionId: `dddddddd-0000-4000-8000-00000000000${n}` });
    await openMoney(
      financeApi(
        [bca, gopay],
        [
          transaction({ ...id(1) }),
          transaction({ ...id(2), type: 'income', note: 'Gaji Desember' }),
          transaction({ ...id(3), type: 'transfer_out', categoryId: null, counterpartAccountId: GOPAY, amount: '200000.00', feeAmount: '2500.00' }),
          transaction({ ...id(4), type: 'adjustment_out', categoryId: null }),
        ],
      ),
    );
    expect(await screen.findByLabelText('Makan & minum, BCA, −Rp27.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Gaji Desember, BCA, +Rp27.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Transfer ke GoPay, BCA, biaya Rp2.500, −Rp200.000')).toBeOnTheScreen();
    expect(screen.getByLabelText('Penyesuaian saldo, BCA, −Rp27.000')).toBeOnTheScreen();
  });
});

describe('Tambah akun', () => {
  test('mengirim nama, jenis, dan saldo; galat server tampil di formulir', async () => {
    const sent: object[] = [];
    let isFull = true;
    const routes = financeApi([bca]);
    const create = routes['POST /accounts'];
    routes['POST /accounts'] = (body, headers) => {
      sent.push(body);
      return isFull ? fail(400, 'AMOUNT_TOO_LARGE', 'Nominal terlalu besar') : create(body, headers);
    };
    await openMoney(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Tambah akun' }));
    expect(screen.getByRole('radio', { name: 'Bank' })).toBeChecked();
    await press('Simpan akun');
    expect(screen.getByText('Nama wajib diisi')).toBeOnTheScreen();
    expect(sent).toEqual([]);

    await type('Nama akun', 'GoPay');
    await userEvent.press(screen.getByRole('radio', { name: 'Dompet digital' }));
    await userEvent.clear(screen.getByLabelText('Saldo saat ini'));
    await type('Saldo saat ini', '1500000');
    expect(screen.getByLabelText('Saldo saat ini')).toHaveDisplayValue('1.500.000');
    await press('Simpan akun');
    expect(await screen.findByText('Nominal terlalu besar')).toBeOnTheScreen();

    isFull = false;
    await press('Simpan akun');
    expect(
      await screen.findByRole('button', { name: 'GoPay, Dompet digital, Rp1.500.000' }),
    ).toBeOnTheScreen();
    expect(sent.at(-1)).toEqual({ name: 'GoPay', type: 'ewallet', initialBalance: '1500000' });
  });

  test('saldo yang dikosongkan berarti nol', async () => {
    let sent: { initialBalance?: string } = {};
    const routes = financeApi([]);
    routes['POST /accounts'] = (body) => {
      sent = body;
      return ok(gopay);
    };
    await openMoney(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Tambah akun' }));
    await type('Nama akun', 'GoPay');
    await userEvent.clear(screen.getByLabelText('Saldo saat ini'));
    await press('Simpan akun');
    expect(sent.initialBalance).toBe('0');
  });
});

describe('Detail akun', () => {
  test('memuat transaksi akun ini saja, dengan kategori dan tanggalnya', async () => {
    const { server } = await openBca(
      financeApi([bca, gopay], [
        transaction({ note: 'Makan siang', txDate: '2020-12-19' }),
        transaction({
          transactionId: 'dddddddd-0000-4000-8000-000000000002',
          type: 'transfer_in',
          categoryId: null,
          counterpartAccountId: GOPAY,
          feeAmount: '2500.00',
          txDate: '2020-12-18',
        }),
      ]),
    );
    expect(await screen.findByLabelText('Makan siang, Makan & minum, 19 Des 2020, −Rp27.000')).toBeOnTheScreen();
    // Biaya transfer dibayar akun asal, jadi tidak disebut di akun tujuan.
    expect(screen.getByLabelText('Dari GoPay, Transfer, 18 Des 2020, +Rp27.000')).toBeOnTheScreen();
    expect(server.calls.some((call) => call.includes(`accountId=${BCA}`))).toBe(true);
  });

  test('mengubah nama dan jenis', async () => {
    const { app } = await openBca(financeApi([bca]));
    await press('Ubah nama dan jenis');
    expect(screen.getByLabelText('Nama akun')).toHaveDisplayValue('BCA');
    await userEvent.clear(screen.getByLabelText('Nama akun'));
    await type('Nama akun', 'Tabungan');
    await userEvent.press(screen.getByRole('radio', { name: 'Lainnya' }));
    await press('Simpan');
    expect(await screen.findByRole('header', { name: 'Tabungan' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe(`/account/${BCA}`);

    await press('Kembali');
    expect(await screen.findByRole('button', { name: /^Tabungan, Lainnya/ })).toBeOnTheScreen();
  });

  test('menyesuaikan saldo: selisih dijelaskan sebelum disimpan', async () => {
    await openBca(financeApi([bca]));
    await press('Sesuaikan saldo');
    expect(screen.queryByText(/Selisih/)).toBeNull();
    await press('Simpan saldo');
    expect(screen.getByText('Saldo wajib diisi')).toBeOnTheScreen();

    await type('Saldo sebenarnya', '11700000');
    expect(screen.getByText(/Selisih −Rp50\.000 .* bukan pengeluaran/)).toBeOnTheScreen();
    await press('Simpan saldo');
    expect(await screen.findByRole('header', { name: 'BCA' })).toBeOnTheScreen();
    expect(screen.getByText('Rp11.700.000')).toBeOnTheScreen();
  });

  test('akun dengan riwayat hanya bisa diarsipkan, setelah konfirmasi', async () => {
    const { app, server } = await openBca(financeApi([bca, gopay], [transaction({})]));
    await userEvent.press(await screen.findByRole('button', { name: 'Arsipkan akun' }));
    expect(screen.queryByRole('button', { name: 'Hapus akun' })).toBeNull();
    expect(screen.getByText('Arsipkan BCA?')).toBeOnTheScreen();
    await press('Batal');
    expect(server.count(`PATCH /accounts/${BCA}`)).toBe(0);

    await press('Arsipkan akun');
    await press('Arsipkan');
    expect(await screen.findByRole('button', { name: 'Akun diarsipkan, 1' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/money');
  });

  test('akun tanpa riwayat bisa dihapus permanen', async () => {
    const { app } = await openBca(financeApi([bca, gopay]));
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus akun' }));
    await press('Hapus permanen');
    expect(await screen.findByRole('button', { name: /^GoPay/ })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/money');
    expect(screen.queryByRole('button', { name: /^BCA/ })).toBeNull();
  });

  test('bila ternyata sudah punya riwayat, alasannya tampil dan tombol hapus hilang', async () => {
    const transactions: object[] = [];
    const routes = financeApi([bca], transactions);
    routes[`DELETE /accounts/${BCA}`] = () => {
      transactions.push(transaction({}));
      return fail(409, 'ACCOUNT_IN_USE', 'Akun ini sudah punya riwayat');
    };
    await openBca(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus akun' }));
    await press('Hapus permanen');
    expect(await screen.findByText('Akun ini sudah punya riwayat')).toBeOnTheScreen();
    expect(await screen.findByLabelText(/^Makan & minum/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Hapus akun' })).toBeNull();
  });

  test('akun yang baru dihapus tidak berganti menjadi pesan kesalahan sebelum layarnya tertutup', async () => {
    const accounts = [bca, gopay];
    await openBca(financeApi(accounts));
    accounts.shift();
    await act(async () => {
      await refreshFinance();
      // React Query baru memberi tahu layar pada putaran berikutnya.
      await jest.advanceTimersByTimeAsync(20);
    });
    expect(screen.queryByText('Akun ini tidak ditemukan.')).toBeNull();
    expect(screen.getByRole('header', { name: 'BCA' })).toBeOnTheScreen();
  });

  test('akun yang tidak ada dijelaskan', async () => {
    await openApp(financeApi([gopay]), { session: true, url: `/account/${BCA}` });
    expect(await screen.findByText('Akun ini tidak ditemukan.')).toBeOnTheScreen();
  });
});

test('tiga tab tersedia di navigasi bawah', async () => {
  await openMoney(financeApi([bca]));
  const tabs = await screen.findAllByRole('tab');
  expect(tabs.map((tab) => tab.props.accessibilityLabel)).toEqual(['Hari ini', 'Uang', 'Pengaturan']);
});
