import { api, refreshSession } from '../src/lib/api';
import { ApiError } from '../src/lib/api-error';
import { queryClient } from '../src/lib/query-client';
import { secureSession } from '../src/lib/secure-session';
import { useIsWaking } from '../src/lib/wake-server';
import { useSession } from '../src/stores/session';

const HEALTH = '/health';
const REFRESH = '/auth/refresh';
const HOUR = 60 * 60_000;

let sent: { path: string; at: number }[];
let start: number;
const elapsed = () => Date.now() - start;
const count = (path: string) => sent.filter((call) => call.path === path).length;
const reply = (body: unknown, status = 200) => ({
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});
const answers: Record<string, unknown> = { [REFRESH]: { accessToken: 'baru', refreshToken: 'refresh-2' } };
const answer = (path: string) => reply({ success: true, data: answers[path] ?? {} });

/** `asleep` menjawab permintaan selama server belum bangun, yaitu `wakesAfter` milidetik pertama. */
function server(wakesAfter: number, asleep: (init: RequestInit) => Promise<unknown> = hold(wakesAfter)) {
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    const path = url.split('/api/v1')[1];
    sent.push({ path, at: elapsed() });
    return elapsed() < wakesAfter ? asleep(init) : answer(path);
  }) as unknown as typeof fetch;
}

/** Permintaan ditahan sampai server bangun. */
const hold = (wakesAfter: number) => (init: RequestInit) =>
  new Promise((resolve, reject) => {
    setTimeout(() => resolve(answer(HEALTH)), wakesAfter - elapsed());
    init.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
  });
const html = async () => reply('<html>Service waking up</html>', 503);
const noInternet = async () => {
  throw new TypeError('Network request failed');
};
const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

let now = Date.now();
beforeEach(async () => {
  jest.useFakeTimers();
  // Setiap tes dimulai lama setelah jawaban terakhir dari server.
  now += 24 * HOUR;
  jest.setSystemTime(now);
  start = now;
  sent = [];
  await secureSession.save('refresh-1');
  useSession.setState({ status: 'loading', accessToken: null });
});
afterEach(() => jest.useRealTimers());

test.each([
  ['menahan permintaan', undefined],
  ['membalas halaman tunggu', html],
])('sesi baru diperbarui setelah server yang %s bangun', async (_, asleep) => {
  server(60_000, asleep);
  const result = refreshSession();
  await pass(59_000);
  expect(count(REFRESH)).toBe(0);
  await pass(5_000);
  await expect(result).resolves.toBe('ok');
  expect(count(REFRESH)).toBe(1);
  expect(await secureSession.load()).toBe('refresh-2');
});

test('tanpa internet langsung gagal dan sesinya tetap ada', async () => {
  server(HOUR, noInternet);
  await expect(refreshSession()).resolves.toBe('offline');
  expect(elapsed()).toBeLessThan(1_000);
  expect(sent.map((call) => call.path)).toEqual([HEALTH]);
  expect(await secureSession.load()).toBe('refresh-1');
});

test('menyerah setelah 90 detik, dan tidak diulang otomatis', async () => {
  server(HOUR);
  const results = Promise.allSettled([api('/a'), api('/b')]);
  await pass(89_000);
  expect(useIsWaking.getState()).toBe(true);
  await pass(2_000);
  const [a, b] = await results;
  expect(a).toMatchObject({ status: 'rejected', reason: { code: 'SERVER_ASLEEP' } });
  expect(b).toEqual(a);
  expect(new Set(sent.map((call) => call.path))).toEqual(new Set([HEALTH]));
  expect(useIsWaking.getState()).toBe(false);

  const retry = queryClient.getDefaultOptions().queries!.retry as (count: number, error: Error) => boolean;
  expect(retry(0, (a as PromiseRejectedResult).reason)).toBe(false);
  expect(retry(0, new ApiError(0, 'NETWORK_ERROR', ''))).toBe(true);
});

test('permintaan bersamaan menunggu satu pemeriksaan', async () => {
  server(10_000);
  const results = Promise.all([api('/a'), api('/b'), api('/c')]);
  await pass(11_000);
  await results;
  expect(sent.map((call) => call.path)).toEqual([HEALTH, '/a', '/b', '/c']);
});

test('keterangan baru muncul setelah 3 detik', async () => {
  server(10_000);
  const result = api('/a');
  await pass(2_900);
  expect(useIsWaking.getState()).toBe(false);
  await pass(200);
  expect(useIsWaking.getState()).toBe(true);
  await pass(8_000);
  await result;
  expect(useIsWaking.getState()).toBe(false);
});

test('server yang baru saja menjawab tidak diperiksa lagi, kecuali sudah lama atau gagal', async () => {
  server(0);
  await api('/a');
  await pass(9 * 60_000);
  await api('/a');
  expect(count(HEALTH)).toBe(1);

  await pass(11 * 60_000);
  await api('/a');
  expect(count(HEALTH)).toBe(2);

  const online = globalThis.fetch;
  globalThis.fetch = noInternet as unknown as typeof fetch;
  await expect(api('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  globalThis.fetch = online;
  await api('/a');
  expect(count(HEALTH)).toBe(3);
});
