import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { AuthTable, usersTable } from '../src/core/database/schema';
import { AppError } from '../src/core/errors/app-error';
import { eventBus } from '../src/core/events/event-bus';
import { resetDb } from './db';

const profiles: Record<string, object> = {
  budi: { providerUserId: 'g-budi', email: 'budi@x.com', emailVerified: true, name: 'Budi G', avatarUrl: 'https://foto.test/b.png' },
  'budi-lain': { providerUserId: 'g-budi-2', email: 'budi@x.com', emailVerified: true, name: 'Budi 2', avatarUrl: '' },
  ani: { providerUserId: 'g-ani', email: 'ani@x.com', emailVerified: true, name: 'Ani', avatarUrl: '' },
  'belum-verifikasi': { providerUserId: 'g-x', email: 'budi@x.com', emailVerified: false, name: 'X', avatarUrl: '' },
};

// Verifikasi token aslinya dites di google-verifier.test.ts.
vi.mock('../src/modules/auth/service/google-verifier', () => ({
  verifyGoogleIdToken: async (idToken: string) => {
    if (!profiles[idToken]) throw new AppError(401, 'OAUTH_FAILED', 'Token Google tidak valid');
    return profiles[idToken];
  },
}));

let app: FastifyInstance;
const onRegistered = vi.fn();
beforeAll(async () => {
  app = await buildApp(getConfig());
  eventBus.on('user.registered', onRegistered);
});
beforeEach(async () => {
  await resetDb();
  onRegistered.mockClear();
});
afterAll(async () => {
  eventBus.off('user.registered', onRegistered);
  await app.close();
});

const call = (method: 'GET' | 'POST' | 'DELETE', path: string, payload?: object, token?: string) =>
  app.inject({
    method,
    url: `/api/v1${path}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload,
  });
const google = (idToken: string) => call('POST', '/auth/oauth/google', { idToken });
const register = async (email = 'budi@x.com') =>
  (await call('POST', '/auth/register', { email, name: 'Budi', password: 'password-budi' })).json()
    .data.accessToken as string;
const link = (idToken: string, token?: string) =>
  call('POST', '/users/me/identities/google', { idToken }, token);
const unlink = (provider: string, token: string) =>
  call('DELETE', `/users/me/identities/${provider}`, undefined, token);
const identities = async (token: string) =>
  (await call('GET', '/users/me/identities', undefined, token)).json().data.sort();

describe('login dengan Google', () => {
  it('membuat pengguna baru lengkap dengan sesi dan foto', async () => {
    const res = await google('budi');
    expect(res.statusCode).toBe(200);
    const { user, accessToken, refreshToken } = res.json().data;
    expect(user).toMatchObject({ email: 'budi@x.com', name: 'Budi G' });
    const me = await call('GET', '/users/me', undefined, accessToken);
    expect(me.json().data.avatarUrl).toBe('https://foto.test/b.png');
    expect((await call('POST', '/auth/refresh', { refreshToken })).statusCode).toBe(200);
    expect(onRegistered).toHaveBeenCalledTimes(1);
  });

  it('login berikutnya memakai pengguna yang sama', async () => {
    const first = (await google('budi')).json().data.user.userId;
    const second = (await google('budi')).json().data.user.userId;
    expect(second).toBe(first);
    expect(onRegistered).toHaveBeenCalledTimes(1);
  });

  it('dua login pertama yang bersamaan hanya membuat satu pengguna', async () => {
    const responses = await Promise.all([google('budi'), google('budi')]);
    expect(responses.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(await db.$count(usersTable)).toBe(1);
    expect(onRegistered).toHaveBeenCalledTimes(1);
  });

  it('menautkan otomatis ke akun password dengan email yang sama', async () => {
    const token = await register();
    expect((await google('budi')).statusCode).toBe(200);
    expect(await db.$count(usersTable)).toBe(1);
    expect(await identities(token)).toEqual(['google', 'password']);
  });

  it('menolak email yang belum diverifikasi Google', async () => {
    const res = await google('belum-verifikasi');
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('EMAIL_UNVERIFIED');
    expect(await db.$count(usersTable)).toBe(0);
  });

  it('menolak akun Google kedua untuk pengguna yang sama', async () => {
    await google('budi');
    const res = await google('budi-lain');
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('GOOGLE_ALREADY_LINKED');
  });

  it.each([
    ['token tidak sah', { idToken: 'palsu' }, 401],
    ['tanpa token', {}, 400],
  ])('%s ditolak', async (_nama, payload, status) => {
    expect((await call('POST', '/auth/oauth/google', payload)).statusCode).toBe(status);
  });
});

describe('menautkan Google', () => {
  it('berhasil walau email Google berbeda, lalu bisa dipakai login', async () => {
    const token = await register();
    expect((await link('ani', token)).statusCode).toBe(200);
    expect((await google('ani')).json().data.user.email).toBe('budi@x.com');
  });

  it('menolak akun Google milik pengguna lain', async () => {
    await google('ani');
    const res = await link('ani', await register());
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('GOOGLE_ALREADY_LINKED');
  });

  it('menolak bila Google sudah tertaut', async () => {
    const token = await register();
    await link('budi', token);
    const res = await link('budi', token);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('ALREADY_LINKED');
  });

  it('wajib login', async () => {
    expect((await link('budi')).statusCode).toBe(401);
  });
});

describe('melepas metode login', () => {
  it('metode yang dilepas tidak bisa dipakai login lagi', async () => {
    const token = await register();
    await link('ani', token);
    expect((await unlink('password', token)).statusCode).toBe(200);
    expect(await identities(token)).toEqual(['google']);
    const login = await call('POST', '/auth/login', { email: 'budi@x.com', password: 'password-budi' });
    expect(login.statusCode).toBe(401);
  });

  it('menolak melepas metode terakhir', async () => {
    const token = await register();
    const res = await unlink('password', token);
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('CANNOT_REMOVE_LAST_IDENTITY');
  });

  it('melepas dua metode bersamaan tetap menyisakan satu', async () => {
    const token = await register();
    await link('ani', token);
    const responses = await Promise.all([unlink('password', token), unlink('google', token)]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 400]);
    expect(await db.$count(AuthTable)).toBe(1);
  });

  it.each([
    ['google', 404],
    ['facebook', 400],
  ])('melepas %s yang tidak tertaut menjawab %i', async (provider, status) => {
    expect((await unlink(provider, await register())).statusCode).toBe(status);
  });
});
