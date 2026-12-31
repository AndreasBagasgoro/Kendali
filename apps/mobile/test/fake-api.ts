type Reply = { status?: number; body?: unknown };
type Handler = (body: any, headers: Record<string, string>, query: Record<string, string>) => Reply | Promise<Reply>;

export const ok = (data: unknown): Reply => ({ status: 200, body: { success: true, data } });
const awake = { ok: true, status: 200, text: async () => '{"success":true}' };
export const fail = (status: number, code: string, message = code): Reply => ({
  status,
  body: { success: false, error: { code, message } },
});

/**
 * Mengganti fetch dengan server palsu dan mencatat setiap permintaan.
 * Rute tanpa `?` berlaku untuk semua isi kuerinya.
 */
export function fakeApi(routes: Record<string, Handler>) {
  const calls: string[] = [];
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const route = `${init.method ?? 'GET'} ${url.replace('http://api.test/api/v1', '')}`;
    // Pemeriksaan apakah server sudah bangun, sebelum permintaan yang sebenarnya.
    if (route === 'GET /health' && !routes[route]) return awake;
    calls.push(route);
    const handler = routes[route] ?? routes[route.split('?')[0]];
    if (!handler) throw new Error(`Rute palsu belum dibuat: ${route}`);
    const { status = 200, body } = await handler(
      init.body ? JSON.parse(init.body as string) : undefined,
      init.headers as Record<string, string>,
      Object.fromEntries(new URL(url).searchParams),
    );
    return {
      ok: status < 400,
      status,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  }) as unknown as typeof fetch;
  return { calls, routes, count: (route: string) => calls.filter((call) => call === route).length };
}

export const offline = (): never => {
  throw new TypeError('Network request failed');
};
