import { eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { RefreshTokensTable } from '../src/core/database/schema';
import { resetDb } from './db';

const USER = { email: 'budi@x.com', name: 'Budi', password: 'password-lama' };
const COOKIE = 'kendali_refresh';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(async () => {
  await resetDb();
  await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: USER });
});
afterAll(() => app.close());

const web = (path: string, { token, payload, headers = { 'x-kendali-web': '1' } }: {
  token?: string;
  payload?: object;
  headers?: Record<string, string>;
} = {}) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/auth/web/${path}`,
    headers,
    ...(token && { cookies: { [COOKIE]: token } }),
    ...(payload && { payload }),
  });
type Response = Awaited<ReturnType<typeof web>>;

const cookieOf = (res: Response) => res.cookies.find(({ name }) => name === COOKIE);
const login = async () => cookieOf(await web('login', { payload: USER }))!.value;
const activeSessions = () => db.$count(RefreshTokensTable, isNull(RefreshTokensTable.revokedAt));

describe('masuk', () => {
  it('menyimpan refresh token hanya di cookie yang tidak bisa dibaca JavaScript', async () => {
    const res = await web('login', { payload: USER });
    expect(res.statusCode).toBe(200);
    expect(cookieOf(res)).toEqual({
      name: COOKIE,
      value: expect.stringMatching(/^[0-9a-f]{80}$/),
      path: '/api/v1/auth/web',
      maxAge: 7 * 24 * 60 * 60,
      httpOnly: true,
      sameSite: 'Strict',
    });
    expect(Object.keys(res.json().data).sort()).toEqual(['accessToken', 'user']);
    expect(res.json().data.user).toMatchObject({ email: USER.email, name: USER.name });

    const { accessToken } = res.json().data;
    const me = await app.inject({ url: '/api/v1/users/me', headers: { authorization: `Bearer ${accessToken}` } });
    expect(me.statusCode).toBe(200);
  });

  it('cookie di produksi hanya dikirim lewat HTTPS', async () => {
    const config = getConfig();
    config.isProduction = true;
    try {
      expect(cookieOf(await web('login', { payload: USER }))).toMatchObject({ secure: true });
    } finally {
      config.isProduction = false;
    }
  });

  it('password salah tidak memasang cookie', async () => {
    const res = await web('login', { payload: { ...USER, password: 'salah-sekali' } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('INVALID_CREDENTIALS');
    expect(res.cookies).toEqual([]);
  });

  it('percobaan gagal dihitung bersama login aplikasi', async () => {
    const wrong = { ...USER, email: 'batas@x.com', password: 'salah-sekali' };
    const mobile = () => app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: wrong });
    for (let i = 0; i < 3; i++) expect((await mobile()).statusCode).toBe(401);
    for (let i = 0; i < 2; i++) expect((await web('login', { payload: wrong })).statusCode).toBe(401);
    expect((await web('login', { payload: wrong })).statusCode).toBe(429);
    expect((await mobile()).statusCode).toBe(429);
  });

  it('login aplikasi tetap membalas refresh token tanpa cookie', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: USER });
    expect(Object.keys(res.json().data).sort()).toEqual(['accessToken', 'refreshToken', 'user']);
    expect(res.cookies).toEqual([]);
  });
});

describe('memperbarui sesi', () => {
  it('mengganti cookie dan tidak membocorkan isinya', async () => {
    const first = await login();
    const res = await web('refresh', { token: first });
    expect(res.statusCode).toBe(200);
    expect(Object.keys(res.json().data)).toEqual(['accessToken']);
    const second = cookieOf(res)!.value;
    expect(second).not.toBe(first);
    expect((await web('refresh', { token: second })).statusCode).toBe(200);
  });

  it('membaca cookie di antara cookie lain', async () => {
    const token = await login();
    const headers = { 'x-kendali-web': '1', cookie: `tema=gelap; x${COOKIE}=salah; ${COOKIE}=${token}; lain=1` };
    expect((await web('refresh', { headers })).statusCode).toBe(200);
  });

  it('dua tab bersamaan tetap masuk dengan satu sesi aktif', async () => {
    const before = await activeSessions();
    const token = await login();
    const responses = await Promise.all([web('refresh', { token }), web('refresh', { token })]);
    expect(responses.map((res) => res.statusCode)).toEqual([200, 200]);
    expect(await activeSessions()).toBe(before + 1);
  });

  it.each([undefined, 'tidak-dikenal'])('cookie %s: 401 dan cookie dihapus', async (token) => {
    const res = await web('refresh', { token });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('TOKEN_EXPIRED');
    expect(cookieOf(res)).toMatchObject({ value: '', maxAge: 0, path: '/api/v1/auth/web' });
  });

  it('cookie lama yang muncul setelah 60 detik mencabut semua sesi', async () => {
    const token = await login();
    await web('refresh', { token });
    await db
      .update(RefreshTokensTable)
      .set({ revokedAt: new Date(Date.now() - 61_000) })
      .where(eq(RefreshTokensTable.userId, (await db.select().from(RefreshTokensTable))[0].userId));
    // Semua token tadi ikut ditandai dicabut; satu sesi baru membuktikan pencabutan menyeluruh.
    await login();
    expect(await activeSessions()).toBe(1);
    expect((await web('refresh', { token })).statusCode).toBe(401);
    expect(await activeSessions()).toBe(0);
  });
});

describe('keluar', () => {
  it('mengakhiri sesi dan menghapus cookie', async () => {
    const token = await login();
    const res = await web('logout', { token });
    expect(res.statusCode).toBe(200);
    expect(cookieOf(res)).toMatchObject({ value: '', maxAge: 0 });
    expect((await web('refresh', { token })).statusCode).toBe(401);
  });

  it.each([undefined, 'tidak-dikenal'])('tetap berhasil dengan cookie %s', async (token) => {
    const res = await web('logout', { token });
    expect(res.statusCode).toBe(200);
    expect(cookieOf(res)).toMatchObject({ value: '', maxAge: 0 });
  });
});

it.each(['login', 'refresh', 'logout'])('%s dari situs lain ditolak', async (path) => {
  const token = await login();
  const res = await web(path, { token, payload: USER, headers: {} });
  expect(res.statusCode).toBe(403);
  expect(res.json().error.code).toBe('WEB_HEADER_REQUIRED');
  expect(res.cookies).toEqual([]);
  expect((await web('refresh', { token })).statusCode).toBe(200);
});
