import { fireEvent, userEvent, waitFor } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { addDays, todayDate } from '../src/lib/date';
import { queryClient } from '../src/lib/query-client';
import { fail, offline, ok } from './fake-api';
import { BCA, bca, financeApi, FOOD, GOPAY, gopay, SALARY, T1, transaction } from './finance-api';
import { openApp, press, resetApp, type, type Routes } from './open-app';

const today = todayDate('Asia/Jakarta');
const yesterday = addDays(today, -1);

const pick = async (name: string | RegExp) => userEvent.press(await screen.findByRole('radio', { name }));

/** Mencatat isi setiap permintaan simpan; `reply` menentukan jawabannya. */
function recording(routes: Routes, reply: (body: any) => ReturnType<typeof ok> = (body) => ok(transaction(body))) {
  const sent: any[] = [];
  routes['POST /transactions'] = (body) => {
    sent.push(body);
    return reply(body);
  };
  return sent;
}

const openNew = async (routes: Routes) => {
  const opened = await openApp(routes, { session: true, url: '/transaction/new' });
  await screen.findByLabelText('Nominal');
  return opened;
};
const openEdit = async (routes: Routes) => {
  const opened = await openApp(routes, { session: true, url: '/money' });
  await userEvent.press(await screen.findByRole('button', { name: /^(Makan|Transfer|Penyesuaian)/ }));
  return opened;
};

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Catat transaksi', () => {
  test.each(['/', '/money', '/habits', '/transactions'])('setelah disimpan kembali ke layar asal: %s', async (url) => {
    const routes = financeApi([bca, gopay]);
    recording(routes);
    const { app } = await openApp(routes, { session: true, url });
    await userEvent.press(await screen.findByRole('button', { name: 'Catat transaksi' }));
    await screen.findByLabelText('Nominal');
    await type('Nominal', '27000');
    await pick('Makan & minum');
    await press('Simpan');
    await waitFor(() => expect(app.getPathname()).toBe(url));
  });

  test('pengeluaran cukup nominal dan kategori; akun dan tanggal terisi sendiri', async () => {
    const routes = financeApi([bca, gopay]);
    const sent = recording(routes);
    const { app } = await openApp(routes, { session: true });
    await userEvent.press(await screen.findByRole('button', { name: 'Catat transaksi' }));
    await screen.findByLabelText('Nominal');
    await type('Nominal', '27000');
    expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp27.000');
    expect(screen.getByRole('button', { name: 'Tanggal, Hari ini' })).toBeOnTheScreen();
    await pick('Makan & minum');
    await press('Simpan');

    expect(await screen.findByText('Total saldo')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/');
    expect(sent).toEqual([
      {
        type: 'expense',
        amount: '27000',
        accountId: BCA,
        categoryId: FOOD,
        txDate: today,
        note: null,
        clientRequestId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/),
      },
    ]);
  });

  test('akun yang terakhir dipakai terpilih lagi, dan kode permintaannya baru', async () => {
    const routes = financeApi([bca, gopay]);
    const sent = recording(routes);
    await openNew(routes);
    await press('Akun, BCA');
    await press(/^GoPay, Dompet digital/);
    await type('Nominal', '1000');
    await pick('Makan & minum');
    await press('Simpan');

    await userEvent.press(await screen.findByRole('button', { name: 'Catat transaksi' }));
    expect(await screen.findByRole('button', { name: 'Akun, GoPay' })).toBeOnTheScreen();
    await type('Nominal', '2000');
    await pick('Makan & minum');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent.map(({ accountId }) => accountId)).toEqual([GOPAY, GOPAY]);
    expect(sent[0].clientRequestId).not.toBe(sent[1].clientRequestId);
  });

  test('Rp menyatu dengan nominal, dan nominal yang dihapus kembali kosong', async () => {
    const routes = financeApi([bca]);
    const sent = recording(routes);
    await openNew(routes);
    const amount = screen.getByLabelText('Nominal');
    expect(screen.queryByText('Rp')).toBeNull();
    await type('Nominal', '1500');
    expect(amount).toHaveDisplayValue('Rp1.500');
    // Menghapus angka terakhir menyisakan "Rp", yang berarti kosong.
    await fireEvent.changeText(amount, 'Rp');
    expect(amount).toHaveDisplayValue('');
    // Angka yang diketik di depan "Rp" tetap terbaca.
    await fireEvent.changeText(amount, '2Rp7');
    expect(amount).toHaveDisplayValue('Rp27');
    await pick('Makan & minum');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent[0].amount).toBe('27');
  });

  test('isian yang kurang dijelaskan dan tidak dikirim', async () => {
    const routes = financeApi([bca]);
    const sent = recording(routes);
    await openNew(routes);
    await press('Simpan');
    expect(screen.getByText('Nominal wajib diisi')).toBeOnTheScreen();
    expect(screen.getByText('Kategori wajib dipilih')).toBeOnTheScreen();
    expect(sent).toEqual([]);
  });

  test('pemasukan memakai kategorinya sendiri', async () => {
    const routes = financeApi([bca]);
    const sent = recording(routes);
    await openNew(routes);
    await pick('Makan & minum');
    await pick('Masuk');
    expect(screen.queryByRole('radio', { name: 'Makan & minum' })).toBeNull();
    await type('Nominal', '8500000');
    await press('Simpan');
    // Kategori pengeluaran yang tadi dipilih tidak boleh ikut terkirim.
    expect(screen.getByText('Kategori wajib dipilih')).toBeOnTheScreen();
    await pick('Gaji');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent).toMatchObject([{ type: 'income', categoryId: SALARY, amount: '8500000' }]);
  });

  test('transfer dengan biaya admin dan catatan', async () => {
    const routes = financeApi([bca, gopay]);
    const sent = recording(routes, (body) =>
      ok(transaction({ ...body, type: 'transfer_out', categoryId: null, counterpartAccountId: body.toAccountId })),
    );
    await openNew(routes);
    await pick('Transfer');
    await type('Nominal', '200000');
    await press('Simpan');
    expect(screen.getByText('Akun tujuan wajib dipilih')).toBeOnTheScreen();

    await press('Ke, Pilih');
    await press(/^GoPay/);
    await press('Biaya admin, Tambah');
    await type('Biaya admin', '2500');
    await press('Selesai');
    await press('Catatan, Tambah');
    await type('Catatan', 'Isi ulang');
    await press('Selesai');
    expect(
      screen.getByText('Saldo BCA berkurang Rp202.500 dan GoPay bertambah Rp200.000.'),
    ).toBeOnTheScreen();
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent).toEqual([
      {
        type: 'transfer',
        amount: '200000',
        accountId: BCA,
        toAccountId: GOPAY,
        feeAmount: '2500',
        txDate: today,
        note: 'Isi ulang',
        clientRequestId: expect.any(String),
      },
    ]);
  });

  test('memilih akun yang sudah ada di sisi lain menukar kedua akun', async () => {
    await openNew(financeApi([bca, gopay]));
    await pick('Transfer');
    await press('Ke, Pilih');
    await press(/^GoPay/);
    await press('Dari, BCA');
    await press(/^GoPay/);
    expect(screen.getByRole('button', { name: 'Dari, GoPay' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ke, BCA' })).toBeOnTheScreen();
  });

  test('koneksi putus: Simpan berikutnya memakai kode permintaan yang sama', async () => {
    let isOnline = false;
    const routes = financeApi([bca]);
    const sent = recording(routes, (body) => (isOnline ? ok(transaction(body)) : offline()));
    await openNew(routes);
    await type('Nominal', '27000');
    await pick('Makan & minum');
    await press('Simpan');
    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeOnTheScreen();

    isOnline = true;
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent).toHaveLength(2);
    expect(sent[0]).toEqual(sent[1]);
  });

  test('isian yang diubah setelah balasan hilang tetap menjadi satu catatan yang benar', async () => {
    // Kiriman pertama tersimpan, tetapi balasannya tidak sampai ke ponsel.
    const stored: any[] = [];
    let isLost = true;
    const routes = financeApi([bca]);
    recording(routes, (body) => {
      const known = stored.find((item) => item.clientRequestId === body.clientRequestId);
      if (!known) stored.push({ ...transaction(body), amount: `${body.amount}.00`, clientRequestId: body.clientRequestId });
      if (isLost) return offline();
      return ok(known ?? stored.at(-1));
    });
    routes[`DELETE /transactions/${T1}`] = () => {
      stored.pop();
      return ok({});
    };
    await openNew(routes);
    await type('Nominal', '27000');
    await pick('Makan & minum');
    await press('Simpan');
    await screen.findByText(/Tidak bisa terhubung ke server/);

    isLost = false;
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '37000');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(stored).toMatchObject([{ amount: '37000.00' }]);
  });

  test('transaksi yang tersimpan tanpa balasan sudah tampil saat pengguna kembali', async () => {
    const stored: object[] = [];
    const routes = financeApi([bca], stored);
    recording(routes, (body) => {
      stored.push(transaction({ ...body, amount: `${body.amount}.00` }));
      return offline();
    });
    await openApp(routes, { session: true, url: '/money' });
    await userEvent.press(await screen.findByRole('button', { name: 'Catat transaksi' }));
    await screen.findByLabelText('Nominal');
    await type('Nominal', '27000');
    await pick('Makan & minum');
    await press('Simpan');
    await screen.findByText(/Tidak bisa terhubung ke server/);

    await press('Kembali');
    expect(await screen.findByRole('button', { name: 'Makan & minum, BCA, −Rp27.000' })).toBeOnTheScreen();
  });

  test('akun arsip tidak bisa dipilih', async () => {
    await openNew(financeApi([{ ...bca, isArchived: true }, gopay]));
    await press('Akun, GoPay');
    expect(screen.getByRole('button', { name: /^GoPay, Dipilih/ })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^BCA/ })).toBeNull();
  });

  test('tanggal lampau bisa dipilih, tanggal setelah hari ini tidak', async () => {
    const routes = financeApi([bca]);
    const sent = recording(routes);
    await openNew(routes);
    await press('Tanggal, Hari ini');
    expect(screen.getByRole('button', { name: 'Bulan berikutnya' })).toBeDisabled();
    const tomorrow = addDays(today, 1);
    if (tomorrow.slice(0, 7) === today.slice(0, 7)) {
      expect(screen.getByTestId(tomorrow)).toBeDisabled();
    }
    await press('Bulan sebelumnya');
    const lastMonth = `${addDays(`${today.slice(0, 8)}01`, -1).slice(0, 8)}15`;
    await userEvent.press(screen.getByTestId(lastMonth));
    await type('Nominal', '1000');
    await pick('Makan & minum');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent[0].txDate).toBe(lastMonth);
  });

  test('pintasan Kemarin', async () => {
    await openNew(financeApi([bca]));
    await press('Tanggal, Hari ini');
    await press('Kemarin');
    expect(screen.getByRole('button', { name: 'Tanggal, Kemarin' })).toBeOnTheScreen();
  });

  test('tanpa akun, pengguna diarahkan membuat akun dulu', async () => {
    const { app } = await openApp(financeApi([]), { session: true, url: '/transaction/new' });
    expect(await screen.findByText('Buat akun dulu')).toBeOnTheScreen();
    await press('Tambah akun');
    expect(app.getPathname()).toBe('/account/new');
  });
});

describe('Ubah transaksi', () => {
  /** Server palsu dengan satu transaksi yang bisa dibaca, diubah, dan dihapus. */
  function withOne(data: object, accounts: Parameters<typeof financeApi>[0] = [bca, gopay]) {
    const items = [transaction(data)];
    const routes = financeApi(accounts, items);
    const sent: object[] = [];
    routes[`GET /transactions/${T1}`] = () => ok(items[0]);
    routes[`PUT /transactions/${T1}`] = (body) => {
      sent.push(body);
      items[0] = { ...items[0], amount: `${body.amount}.00`, note: body.note };
      return ok(items[0]);
    };
    routes[`DELETE /transactions/${T1}`] = () => {
      items.pop();
      return ok({});
    };
    return { routes, sent, items };
  }

  test('mengubah nominal; membukanya lagi menampilkan nilai terbaru', async () => {
    const { routes, sent } = withOne({ note: 'Makan siang', txDate: yesterday });
    const { app } = await openEdit(routes);
    expect(await screen.findByLabelText('Nominal')).toHaveDisplayValue('Rp27.000');
    expect(screen.queryByRole('radio', { name: 'Transfer' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Makan & minum' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Tanggal, Kemarin' })).toBeOnTheScreen();
    await userEvent.clear(screen.getByLabelText('Nominal'));
    await type('Nominal', '30000');
    await press('Simpan');
    expect(await screen.findByRole('button', { name: /^Makan siang, BCA, −Rp30\.000/ })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/money');
    expect(sent).toEqual([
      { type: 'expense', amount: '30000', accountId: BCA, categoryId: FOOD, txDate: yesterday, note: 'Makan siang' },
    ]);

    await press(/^Makan siang/);
    expect(await screen.findByLabelText('Nominal')).toHaveDisplayValue('Rp30.000');
  });

  test('transfer yang dibuka dari sisi masuk tetap terkirim dengan arah aslinya', async () => {
    const { routes, sent } = withOne({
      type: 'transfer_in',
      accountId: GOPAY,
      counterpartAccountId: BCA,
      categoryId: null,
      amount: '200000.00',
      feeAmount: '2500.00',
    });
    await openEdit(routes);
    expect(await screen.findByRole('button', { name: 'Dari, BCA' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ke, GoPay' })).toBeOnTheScreen();
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent).toMatchObject([{ type: 'transfer', accountId: BCA, toAccountId: GOPAY, feeAmount: '2500.00' }]);
  });

  test('akun arsip milik transaksi ini tetap tampil dan bisa disimpan', async () => {
    const { routes, sent } = withOne({}, [gopay, { ...bca, isArchived: true }]);
    await openEdit(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Akun, BCA' }));
    expect(screen.getByRole('button', { name: /^BCA, Dipilih/ })).toBeOnTheScreen();
    await press('Batal');
    await press('Simpan');
    await screen.findByText('Total saldo');
    expect(sent).toMatchObject([{ accountId: BCA }]);
  });

  test('menghapus meminta konfirmasi', async () => {
    const { routes, items } = withOne({ note: 'Makan siang' });
    const { server } = await openEdit(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus transaksi' }));
    await press('Batal');
    expect(server.count(`DELETE /transactions/${T1}`)).toBe(0);
    await press('Hapus transaksi');
    await press('Hapus');
    expect(await screen.findByText('Total saldo')).toBeOnTheScreen();
    expect(items).toEqual([]);
    expect(screen.queryByRole('button', { name: /^Makan siang/ })).toBeNull();
  });

  test('perubahan yang tersimpan tanpa balasan sudah tampil saat pengguna kembali', async () => {
    const stored = [transaction({})];
    const routes = financeApi([bca], stored);
    routes[`GET /transactions/${T1}`] = () => ok(stored[0]);
    routes[`PUT /transactions/${T1}`] = () => {
      stored[0] = transaction({ amount: '37000.00' });
      return offline();
    };
    await openEdit(routes);
    await screen.findByLabelText('Nominal');
    await press('Simpan');
    await screen.findByText(/Tidak bisa terhubung ke server/);

    await press('Kembali');
    expect(await screen.findByRole('button', { name: 'Makan & minum, BCA, −Rp37.000' })).toBeOnTheScreen();
  });

  test('hapus yang diulang setelah balasannya hilang dianggap berhasil', async () => {
    const { routes } = withOne({});
    routes[`DELETE /transactions/${T1}`] = () => fail(404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan');
    const { app } = await openEdit(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus transaksi' }));
    await press('Hapus');
    await screen.findByText('Total saldo');
    expect(app.getPathname()).toBe('/money');
  });

  test('penyesuaian saldo tidak bisa diubah, tetapi bisa dihapus', async () => {
    const { routes, items } = withOne({ type: 'adjustment_out', categoryId: null });
    await openEdit(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Hapus transaksi' }));
    expect(screen.queryByRole('button', { name: 'Simpan' })).toBeNull();
    await press('Hapus');
    await screen.findByText('Total saldo');
    expect(items).toEqual([]);
  });

  test('penolakan server tampil di formulir', async () => {
    const { routes } = withOne({});
    routes[`PUT /transactions/${T1}`] = () => fail(400, 'AMOUNT_TOO_LARGE', 'Nominal terlalu besar');
    await openEdit(routes);
    await userEvent.press(await screen.findByRole('button', { name: 'Simpan' }));
    expect(await screen.findByText('Nominal terlalu besar')).toBeOnTheScreen();
  });

  test('transaksi yang sudah tidak ada dijelaskan', async () => {
    const routes = financeApi([bca]);
    routes[`GET /transactions/${T1}`] = () => fail(404, 'TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan');
    await openApp(routes, { session: true, url: `/transaction/${T1}` });
    expect(await screen.findByText('Transaksi tidak ditemukan')).toBeOnTheScreen();
  });
});
