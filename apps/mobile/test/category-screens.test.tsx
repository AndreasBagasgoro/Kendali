import { userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { queryClient } from '../src/lib/query-client';
import { fail, ok } from './fake-api';
import { bca, category, financeApi, FOOD, food, salary, transaction } from './finance-api';
import { openApp, press, resetApp, type, type Routes } from './open-app';

const OTHER = 'cccccccc-0000-4000-8000-000000000003';
const SHOPPING = 'cccccccc-0000-4000-8000-000000000004';
const other = category(OTHER, 'Lainnya', 'expense', 'other');
const shopping = category(SHOPPING, 'Belanja', 'expense', 'shopping');

/** Server palsu yang mengingat kategori. `used`: kategori yang punya transaksi. */
function categoryApi(categories = [food, other, salary, shopping], used: string[] = []) {
  const routes = financeApi([bca], [], categories);
  const sent: object[] = [];
  const deleted: object[] = [];
  routes['GET /transactions'] = (_body, _headers, { categoryId }) =>
    ok({ items: used.includes(categoryId) ? [transaction({ categoryId })] : [], nextCursor: null });
  routes['POST /categories'] = (body) => {
    sent.push(body);
    categories.push(category('cccccccc-0000-4000-8000-000000000009', body.name, body.type, body.icon));
    return ok(categories.at(-1));
  };
  for (const { categoryId } of [...categories]) {
    const index = () => categories.findIndex((item) => item.categoryId === categoryId);
    routes[`PATCH /categories/${categoryId}`] = (body) => {
      sent.push(body);
      categories[index()] = { ...categories[index()], ...body };
      return ok(categories[index()]);
    };
    routes[`DELETE /categories/${categoryId}`] = (_body, _headers, query) => {
      deleted.push({ categoryId, ...query });
      if (used.includes(categoryId) && !query.moveTo) return fail(409, 'CATEGORY_IN_USE', 'Masih dipakai');
      categories.splice(index(), 1);
      return ok({});
    };
  }
  return { routes, sent, deleted };
}

const openList = (routes: Routes) => openApp(routes, { session: true, url: '/categories' });
const openShopping = async (routes: Routes) => {
  const opened = await openList(routes);
  await userEvent.press(await screen.findByRole('button', { name: 'Belanja' }));
  await screen.findByRole('header', { name: 'Ubah kategori' });
  return opened;
};
const pick = (name: string) => userEvent.press(screen.getByRole('radio', { name }));

beforeEach(async () => {
  await resetApp();
  queryClient.setDefaultOptions({ queries: { retry: false } });
});
afterEach(() => queryClient.clear());

describe('Daftar kategori', () => {
  test('dibuka dari Pengaturan dan dipisah menurut jenis', async () => {
    const { app } = await openApp(categoryApi().routes, { session: true, url: '/settings' });
    await userEvent.press(await screen.findByRole('button', { name: 'Kategori' }));
    expect(app.getPathname()).toBe('/categories');
    expect(await screen.findByRole('button', { name: 'Makan & minum' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Gaji' })).toBeNull();
    await pick('Masuk');
    expect(screen.getByRole('button', { name: 'Gaji' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Makan & minum' })).toBeNull();
  });

  test('menambah kategori sesuai jenis yang sedang dibuka', async () => {
    const { routes, sent } = categoryApi();
    const { app } = await openList(routes);
    await screen.findByRole('button', { name: 'Belanja' });
    await pick('Masuk');
    await press('Tambah kategori');
    await press('Simpan');
    expect(screen.getByText('Nama wajib diisi')).toBeOnTheScreen();
    await type('Nama', 'Freelance');
    await pick('Bintang');
    await press('Simpan');
    expect(await screen.findByRole('button', { name: 'Freelance' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/categories');
    expect(sent).toEqual([{ name: 'Freelance', type: 'income', icon: 'bonus' }]);
  });
});

describe('Ubah kategori', () => {
  test('mengubah nama dan ikon', async () => {
    const { routes, sent } = categoryApi();
    await openShopping(routes);
    expect(screen.getByRole('radio', { name: 'Tas belanja' })).toBeChecked();
    await userEvent.clear(screen.getByLabelText('Nama'));
    await type('Nama', 'Kado');
    await pick('Hadiah');
    await press('Simpan');
    expect(await screen.findByRole('button', { name: 'Kado' })).toBeOnTheScreen();
    expect(sent).toEqual([{ name: 'Kado', icon: 'gift' }]);
  });

  test('nama yang sudah dipakai dijelaskan di kolomnya', async () => {
    const { routes } = categoryApi();
    routes[`PATCH /categories/${SHOPPING}`] = () =>
      fail(409, 'CATEGORY_EXISTS', 'Kategori dengan nama ini sudah ada');
    await openShopping(routes);
    await press('Simpan');
    expect(await screen.findByText('Kategori dengan nama ini sudah ada')).toBeOnTheScreen();
    await type('Nama', 'x');
    expect(screen.queryByText('Kategori dengan nama ini sudah ada')).toBeNull();
  });

  test('kategori yang tidak ada dijelaskan', async () => {
    await openApp(categoryApi().routes, { session: true, url: '/category/tidak-ada' });
    expect(await screen.findByText('Kategori ini tidak ditemukan.')).toBeOnTheScreen();
  });
});

describe('Hapus kategori', () => {
  test('yang belum dipakai langsung dihapus setelah konfirmasi', async () => {
    const { routes, deleted } = categoryApi();
    const { app } = await openShopping(routes);
    await press('Hapus kategori');
    await press('Batal');
    expect(deleted).toEqual([]);
    await press('Hapus kategori');
    await press('Hapus');
    expect(await screen.findByRole('button', { name: 'Tambah kategori' })).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/categories');
    expect(deleted).toEqual([{ categoryId: SHOPPING }]);
  });

  test('yang masih dipakai: transaksinya dipindahkan ke kategori sejenis', async () => {
    const { routes, deleted } = categoryApi(undefined, [SHOPPING]);
    const { app } = await openShopping(routes);
    await press('Hapus kategori');
    expect(screen.getByText(/masih dipakai/)).toBeOnTheScreen();
    await press('Pindahkan ke, Lainnya');
    // Kategori pemasukan dan kategori ini sendiri tidak ditawarkan.
    expect(screen.queryByRole('button', { name: /^Gaji/ })).toBeNull();
    await press(/^Makan & minum/);
    await press('Pindahkan dan hapus');
    await screen.findByRole('button', { name: 'Tambah kategori' });
    expect(app.getPathname()).toBe('/categories');
    expect(deleted).toEqual([{ categoryId: SHOPPING, moveTo: FOOD }]);
  });

  test('ternyata dipakai saat dihapus: pemindahan baru ditawarkan', async () => {
    const used: string[] = [];
    const { routes, deleted } = categoryApi(undefined, used);
    await openShopping(routes);
    used.push(SHOPPING);
    await press('Hapus kategori');
    await press('Hapus');
    await userEvent.press(await screen.findByRole('button', { name: 'Pindahkan dan hapus' }));
    await screen.findByRole('button', { name: 'Tambah kategori' });
    expect(deleted).toEqual([{ categoryId: SHOPPING }, { categoryId: SHOPPING, moveTo: OTHER }]);
  });

  test('satu-satunya kategori yang masih dipakai tidak bisa dihapus', async () => {
    const { routes, deleted } = categoryApi([salary, shopping], [SHOPPING]);
    await openShopping(routes);
    await press('Hapus kategori');
    expect(screen.getByText(/Tambah kategori lain dulu/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Pindahkan dan hapus' })).toBeNull();
    await press('Tutup');
    expect(deleted).toEqual([]);
  });
});

test('mencatat tanpa kategori: diarahkan membuat kategori, lalu isiannya masih ada', async () => {
  await openApp(categoryApi([salary]).routes, { session: true, url: '/transaction/new' });
  await screen.findByLabelText('Nominal');
  await type('Nominal', '5000');
  expect(screen.getByText('Belum ada kategori pengeluaran.')).toBeOnTheScreen();
  await press('Tambah kategori');
  await type('Nama', 'Jajan');
  await press('Simpan');
  expect(await screen.findByRole('radio', { name: 'Jajan' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Nominal')).toHaveDisplayValue('Rp5.000');
});
