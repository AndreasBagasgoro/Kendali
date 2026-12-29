import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { AuthTable, usersTable } from '../src/core/database/schema';
import { eventBus } from '../src/core/events/event-bus';
import { createLoginLimiter } from '../src/core/middleware/rate-limit';
import * as authRepository from '../src/modules/auth/repository/auth.repository';
import { resetDb } from './db';

vi.mock('../src/modules/auth/repository/auth.repository', async (importOriginal) => {
  const actual = await importOriginal<typeof authRepository>();
  return { ...actual, createAuthIdentity: vi.fn(actual.createAuthIdentity) };
});

const PASSWORD = 'password-benar';

let app: FastifyInstance;
const onRegistered = vi.fn();

beforeAll(() => {
  eventBus.on('user.registered', onRegistered);
});
beforeEach(async () => {
  await resetDb();
  onRegistered.mockClear();
  app = await buildApp(getConfig());
  return () => app.close();
});
afterAll(() => {
  eventBus.off('user.registered', onRegistered);
});

const post = (path: string, payload: object, token?: string) =>
  app.inject({
    method: 'POST',
    url: `/api/v1${path}`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    payload,
  });
const register = (email = 'budi@x.com') =>
  post('/auth/register', { email, name: 'Budi', password: PASSWORD });
const login = (password: string, email = 'budi@x.com') => post('/auth/login', { email, password });

describe('pendaftaran', () => {
  it('tidak menyisakan pengguna bila pembuatan metode login gagal', async () => {
    vi.mocked(authRepository.createAuthIdentity).mockRejectedValueOnce(new Error('gagal'));
    const res = await register();
    expect(res.statusCode).toBe(500);
    expect(await db.$count(usersTable)).toBe(0);
    expect(onRegistered).not.toHaveBeenCalled();
  });

  it('menganggap email yang hanya beda huruf besar sebagai akun yang sama', async () => {
    expect((await register('Budi@X.com')).statusCode).toBe(201);
    const res = await register('budi@x.com');
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('EMAIL_TAKEN');
  });

  it('dua pendaftaran bersamaan menghasilkan satu 201 dan satu 409', async () => {
    const responses = await Promise.all([register(), register()]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    expect(await db.$count(usersTable)).toBe(1);
    expect(onRegistered).toHaveBeenCalledTimes(1);
  });
});

describe('pesan kesalahan pendaftaran', () => {
  it('menjelaskan batas panjang password dan email', async () => {
    const messageFor = async (email: string, password: string) =>
      (await post('/auth/register', { email, name: 'Budi', password })).json().error.message;

    expect(await messageFor('budi@x.com', 'pendek')).toBe('Password minimal 8 karakter');
    expect(await messageFor(`${'a'.repeat(250)}@x.com`, PASSWORD)).toBe(
      'Email maksimal 255 karakter',
    );
  });
});

describe('pembatasan login', () => {
  it('memblokir percobaan ke-6, juga dengan password benar', async () => {
    await register();
    for (let i = 0; i < 5; i++) {
      expect((await login('salah')).statusCode).toBe(401);
    }
    const res = await login(PASSWORD);
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('TOO_MANY_ATTEMPTS');
  });

  it('tidak bisa dilewati dengan mengirim banyak percobaan bersamaan', async () => {
    await register();
    const responses = await Promise.all(Array.from({ length: 8 }, () => login('salah')));
    expect(responses.filter((r) => r.statusCode === 401)).toHaveLength(5);
    expect(responses.filter((r) => r.statusCode === 429)).toHaveLength(3);
  });

  it('tidak memengaruhi email lain', async () => {
    await register();
    await register('ani@x.com');
    for (let i = 0; i < 5; i++) await login('salah');
    expect((await login(PASSWORD, 'ani@x.com')).statusCode).toBe(200);
  });

  it('mengosongkan hitungan setelah login berhasil', async () => {
    await register();
    for (let i = 0; i < 4; i++) await login('salah');
    expect((await login(PASSWORD)).statusCode).toBe(200);
    for (let i = 0; i < 4; i++) await login('salah');
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });

  it('membuka blokir setelah 15 menit', () => {
    let time = 0;
    const limiter = createLoginLimiter({ max: 5, windowMs: 900_000, now: () => time });
    for (let i = 0; i < 5; i++) limiter.fail('a');
    time = 899_999;
    expect(limiter.check('a')).toBe(false);
    time = 900_000;
    expect(limiter.check('a')).toBe(true);
  });
});

describe('menambah password', () => {
  async function googleOnlyToken() {
    const token = (await register()).json().data.accessToken;
    await db.delete(AuthTable);
    onRegistered.mockClear();
    return token;
  }

  it('bisa dipakai login dan tidak dianggap pendaftaran baru', async () => {
    const token = await googleOnlyToken();
    const res = await post('/users/me/identities/password', { password: 'password-baru' }, token);
    expect(res.statusCode).toBe(200);
    expect(onRegistered).not.toHaveBeenCalled();
    expect((await login('password-baru')).statusCode).toBe(200);
  });

  it('dua permintaan bersamaan hanya berhasil sekali', async () => {
    const token = await googleOnlyToken();
    const link = () => post('/users/me/identities/password', { password: 'password-baru' }, token);
    const responses = await Promise.all([link(), link()]);
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  });
});
