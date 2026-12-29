import { secureSession } from '../src/lib/secure-session.web';

const data = new Map<string, string>();
const dev = globalThis as unknown as { __DEV__: boolean };

beforeEach(() => {
  data.clear();
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    },
  });
});
afterEach(() => {
  dev.__DEV__ = true;
});

it('menyimpan sesi di tab browser saat pengembangan', async () => {
  await secureSession.save('token-1');
  expect(await secureSession.load()).toBe('token-1');
  await secureSession.clear();
  expect(await secureSession.load()).toBeNull();
});

it('menolak menyimpan token di browser pada aplikasi rilis', async () => {
  dev.__DEV__ = false;
  await expect(secureSession.save('token-1')).rejects.toThrow(/pengembangan/);
  expect(data.size).toBe(0);
});
