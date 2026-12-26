export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://test:test@127.0.0.1:55432/kendali_test';

export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`Menolak memakai database "${name}": nama database tes harus berakhiran _test`);
  }
}
