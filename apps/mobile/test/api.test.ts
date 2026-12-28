import { api, ApiError, refreshSession } from '../src/lib/api';
import { secureSession } from '../src/lib/secure-session';
import { useSession } from '../src/stores/session';
import { fail, fakeApi, offline, ok } from './fake-api';

const REFRESH = 'POST /auth/refresh';
const ME = 'GET /users/me';

beforeEach(async () => {
  await secureSession.save('refresh-1');
  useSession.setState({ status: 'signedIn', accessToken: 'basi' });
});

const meWithValidToken = (_: unknown, headers: Record<string, string>) =>
  headers.Authorization === 'Bearer baru' ? ok({ name: 'Budi' }) : fail(401, 'UNAUTHORIZED');

test('mengirim access token dan mengembalikan isi data', async () => {
  fakeApi({ [ME]: (_, headers) => ok({ auth: headers.Authorization }) });
  await expect(api('/users/me')).resolves.toEqual({ auth: 'Bearer basi' });
});

test('dua respons 401 bersamaan hanya memicu satu refresh', async () => {
  const server = fakeApi({
    [ME]: meWithValidToken,
    [REFRESH]: (body) => {
      expect(body).toEqual({ refreshToken: 'refresh-1' });
      return ok({ accessToken: 'baru', refreshToken: 'refresh-2' });
    },
  });

  await expect(Promise.all([api('/users/me'), api('/users/me')])).resolves.toEqual([
    { name: 'Budi' },
    { name: 'Budi' },
  ]);
  expect(server.count(REFRESH)).toBe(1);
  expect(await secureSession.load()).toBe('refresh-2');
});

test('401 yang datang terlambat memakai token baru tanpa refresh lagi', async () => {
  const server = fakeApi({
    [ME]: (_, headers) => {
      const reply = meWithValidToken(_, headers);
      useSession.setState({ accessToken: 'baru' });
      return reply;
    },
  });
  await expect(api('/users/me')).resolves.toEqual({ name: 'Budi' });
  expect(server.count(REFRESH)).toBe(0);
});

test('sesi yang ditolak server dihapus dan pengguna keluar', async () => {
  fakeApi({ [ME]: () => fail(401, 'UNAUTHORIZED'), [REFRESH]: () => fail(401, 'TOKEN_EXPIRED') });

  await expect(api('/users/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  expect(useSession.getState()).toMatchObject({ status: 'signedOut', accessToken: null });
  expect(await secureSession.load()).toBeNull();
});

test.each([
  ['jaringan putus', offline],
  ['server rusak', () => fail(500, 'INTERNAL_ERROR')],
  ['balasan bukan JSON', () => ({ status: 502, body: '<html>Bad gateway</html>' })],
])('sesi dipertahankan saat refresh gagal karena %s', async (_, reply) => {
  fakeApi({ [ME]: () => fail(401, 'UNAUTHORIZED'), [REFRESH]: reply });

  await expect(refreshSession()).resolves.toBe('offline');
  await expect(api('/users/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  expect(await secureSession.load()).toBe('refresh-1');
  expect(useSession.getState().status).toBe('signedIn');
});

test('password lama salah tidak dianggap sesi habis', async () => {
  const server = fakeApi({
    'PATCH /users/me/password': () => fail(401, 'WRONG_PASSWORD', 'Password lama salah'),
  });
  await expect(
    api('/users/me/password', { method: 'PATCH', body: { oldPassword: 'a', newPassword: 'b' } }),
  ).rejects.toEqual(new ApiError(401, 'WRONG_PASSWORD', 'Password lama salah'));
  expect(server.count(REFRESH)).toBe(0);
});

test('tidak mengulang terus bila token baru tetap ditolak', async () => {
  const server = fakeApi({
    [ME]: () => fail(401, 'UNAUTHORIZED'),
    [REFRESH]: () => ok({ accessToken: 'baru', refreshToken: 'refresh-2' }),
  });
  await expect(api('/users/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  expect(server.count(ME)).toBe(2);
  expect(server.count(REFRESH)).toBe(1);
});

test('hasil refresh diabaikan bila pengguna sudah keluar', async () => {
  fakeApi({
    [REFRESH]: async () => {
      await useSession.getState().signOut();
      return ok({ accessToken: 'baru', refreshToken: 'refresh-2' });
    },
  });
  await expect(refreshSession()).resolves.toBe('expired');
  expect(await secureSession.load()).toBeNull();
  expect(useSession.getState()).toMatchObject({ status: 'signedOut', accessToken: null });
});

test('permintaan yang terlalu lama dihentikan', async () => {
  jest.useFakeTimers();
  globalThis.fetch = jest.fn(
    (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
      }),
  ) as unknown as typeof fetch;
  const request = expect(api('/users/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  await jest.advanceTimersByTimeAsync(15_000);
  await request;
  jest.useRealTimers();
});
