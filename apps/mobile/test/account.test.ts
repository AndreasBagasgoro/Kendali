import * as account from '../src/lib/account';
import { ApiError, networkError } from '../src/lib/api-error';
import { formError } from '../src/lib/form-error';
import { secureSession } from '../src/lib/secure-session';
import { useSession } from '../src/stores/session';
import { fail, fakeApi, offline, ok } from './fake-api';

beforeEach(async () => {
  await secureSession.save('refresh-1');
  useSession.setState({ status: 'signedIn', accessToken: 'akses' });
});

describe('ganti password', () => {
  const input = { oldPassword: 'rahasia123', newPassword: 'rahasia456' };

  test('berhasil: ponsel ini ikut keluar, karena server mencabut semua sesi', async () => {
    const server = fakeApi({
      'PATCH /users/me/password': (body) => {
        expect(body).toEqual(input);
        return ok({ message: 'Password berhasil diubah' });
      },
    });
    await account.changePassword(input);

    expect(server.calls).toEqual(['PATCH /users/me/password']);
    expect(useSession.getState().status).toBe('signedOut');
    expect(await secureSession.load()).toBeNull();
  });

  test.each([
    ['password lama salah', () => fail(401, 'WRONG_PASSWORD', 'Password lama salah')],
    ['tanpa internet', offline],
  ])('%s: tetap masuk', async (_name, reply) => {
    fakeApi({ 'PATCH /users/me/password': reply });
    await expect(account.changePassword(input)).rejects.toThrow(ApiError);

    expect(useSession.getState().status).toBe('signedIn');
    expect(await secureSession.load()).toBe('refresh-1');
  });
});

test('profil dan penautan memakai alamat serta isi yang benar', async () => {
  const bodies: unknown[] = [];
  const keep = (reply: unknown) => (body: unknown) => {
    bodies.push(body);
    return ok(reply);
  };
  const server = fakeApi({
    'GET /users/me': keep({ name: 'Budi' }),
    'PATCH /users/me': keep({ name: 'Budi S' }),
    'POST /users/me/identities/password': keep({}),
    'POST /users/me/identities/google': keep({}),
  });

  expect(await account.getProfile()).toEqual({ name: 'Budi' });
  expect(await account.updateProfile({ name: 'Budi S' })).toEqual({ name: 'Budi S' });
  await account.addPassword('rahasia123');
  await account.linkGoogle('token-google');

  expect(server.calls).toHaveLength(4);
  expect(bodies).toEqual([
    undefined,
    { name: 'Budi S' },
    { password: 'rahasia123' },
    { idToken: 'token-google' },
  ]);
});

test('metode masuk yang sudah terpasang', async () => {
  fakeApi({ 'GET /users/me/identities': () => ok(['password']) });
  expect(await account.getSignInMethods()).toEqual(['password']);
});

describe('pesan kesalahan di formulir', () => {
  test.each([
    ['EMAIL_TAKEN', 409, 'email'],
    ['WRONG_PASSWORD', 401, 'oldPassword'],
  ])('%s tampil di kolomnya', (code, status, field) => {
    expect(formError(new ApiError(status, code, 'Pesan API'))).toEqual({ [field]: 'Pesan API' });
  });

  test('email atau password salah menandai kedua kolom', () => {
    expect(
      formError(new ApiError(401, 'INVALID_CREDENTIALS', 'Email atau password salah')),
    ).toEqual({ form: 'Email atau password salah', email: '', password: '' });
  });

  test('kesalahan lain tampil di atas formulir', () => {
    expect(formError(new ApiError(429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan'))).toEqual({
      form: 'Terlalu banyak percobaan',
    });
    expect(formError(networkError()).form).toContain('koneksi internet');
  });

  test('kesalahan tak terduga tidak menampilkan pesan teknis', () => {
    expect(formError(new TypeError('undefined is not a function'))).toEqual({
      form: 'Terjadi kesalahan. Coba lagi.',
    });
  });
});
