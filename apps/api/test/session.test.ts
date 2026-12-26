import { eq, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { RefreshTokensTable } from '../src/core/database/schema';
import { resetDb } from './db';

const USER = { email: 'budi@x.com', name: 'Budi', password: 'password-lama' };

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(() => resetDb());
afterAll(() => app.close());

const post = (path: string, payload: object) =>
  app.inject({ method: 'POST', url: `/api/v1/auth/${path}`, payload });
const refresh = (refreshToken: string) => post('refresh', { refreshToken });

/** Mendaftar dan mengembalikan token sesi pertama. */
const register = async () => (await post('register', USER)).json().data;
/** Login lagi, seperti dari perangkat lain. */
const loginAgain = async () => (await post('login', USER)).json().data.refreshToken as string;

/** Memundurkan waktu pencabutan semua token, seolah-olah sudah lama terjadi. */
async function ageRevocations(seconds: number) {
  const rows = await db.select().from(RefreshTokensTable);
  for (const row of rows) {
    if (!row.revokedAt) continue;
    await db
      .update(RefreshTokensTable)
      .set({ revokedAt: new Date(row.revokedAt.getTime() - seconds * 1000) })
      .where(eq(RefreshTokensTable.refreshTokenId, row.refreshTokenId));
  }
}

const activeSessions = () => db.$count(RefreshTokensTable, isNull(RefreshTokensTable.revokedAt));

describe('memperbarui sesi', () => {
  it('menghasilkan token baru yang bisa dipakai lagi', async () => {
    const first = await register();
    const res = await refresh(first.refreshToken);
    expect(res.statusCode).toBe(200);
    const second = res.json().data;
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect((await refresh(second.refreshToken)).statusCode).toBe(200);
    expect(await activeSessions()).toBe(1);
  });

  it('menolak token yang tidak dikenal', async () => {
    const res = await refresh('tidak-dikenal');
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('TOKEN_EXPIRED');
  });

  it('menolak token yang sudah kedaluwarsa', async () => {
    const { refreshToken } = await register();
    await db.update(RefreshTokensTable).set({ expiresAt: new Date(Date.now() - 1000) });
    expect((await refresh(refreshToken)).statusCode).toBe(401);
  });
});

describe('koneksi putus saat memperbarui sesi', () => {
  it('token lama bisa dicoba lagi dan hanya satu sesi yang aktif', async () => {
    const { refreshToken } = await register();
    await refresh(refreshToken); // respons ini tidak pernah sampai ke ponsel
    await refresh(refreshToken); // yang ini juga
    const retry = await refresh(refreshToken);
    expect(retry.statusCode).toBe(200);
    expect(await activeSessions()).toBe(1);
    expect((await refresh(retry.json().data.refreshToken)).statusCode).toBe(200);
  });

  it('dua permintaan bersamaan dengan token yang sama tetap menyisakan satu sesi', async () => {
    const { refreshToken } = await register();
    const responses = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(responses.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(await activeSessions()).toBe(1);
  });
});

describe('token lama dipakai lagi setelah 60 detik', () => {
  it('dianggap dicuri dan semua sesi pengguna dicabut', async () => {
    const { refreshToken } = await register();
    const otherDevice = await loginAgain();
    const current = (await refresh(refreshToken)).json().data.refreshToken;
    await ageRevocations(61);

    expect((await refresh(refreshToken)).statusCode).toBe(401);
    expect(await activeSessions()).toBe(0);
    expect((await refresh(current)).statusCode).toBe(401);
    expect((await refresh(otherDevice)).statusCode).toBe(401);
  });

  it('tidak mencabut sesi pengguna lain', async () => {
    const { refreshToken } = await register();
    const other = (await post('register', { ...USER, email: 'ani@x.com' })).json().data;
    await refresh(refreshToken);
    await ageRevocations(61);
    await refresh(refreshToken);
    expect((await refresh(other.refreshToken)).statusCode).toBe(200);
  });
});

describe('mengakhiri sesi', () => {
  it.each(['logout', 'logout-all'])('%s menolak token yang tidak dikenal', async (path) => {
    const res = await post(path, { refreshToken: 'tidak-dikenal' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('INVALID_TOKEN');
  });

  it('logout hanya mengakhiri sesi di perangkat itu', async () => {
    const { refreshToken } = await register();
    const otherDevice = await loginAgain();
    expect((await post('logout', { refreshToken })).statusCode).toBe(200);
    expect((await refresh(refreshToken)).statusCode).toBe(401);
    expect((await refresh(otherDevice)).statusCode).toBe(200);
  });

  it('logout-all mengakhiri semua sesi', async () => {
    const { refreshToken } = await register();
    const otherDevice = await loginAgain();
    expect((await post('logout-all', { refreshToken })).statusCode).toBe(200);
    expect((await refresh(refreshToken)).statusCode).toBe(401);
    expect((await refresh(otherDevice)).statusCode).toBe(401);
  });

  it.each(['logout', 'logout-all'])(
    'token sebelumnya tidak bisa menghidupkan sesi lagi setelah %s',
    async (path) => {
      const { refreshToken } = await register();
      const current = (await refresh(refreshToken)).json().data.refreshToken;
      await post(path, { refreshToken: current });
      expect((await refresh(refreshToken)).statusCode).toBe(401);
      expect(await activeSessions()).toBe(0);
    },
  );

  it('ganti password mengakhiri semua sesi, termasuk yang sedang diperbarui', async () => {
    const { accessToken, refreshToken } = await register();
    const [change] = await Promise.all([
      app.inject({
        method: 'PATCH',
        url: '/api/v1/users/me/password',
        headers: { authorization: `Bearer ${accessToken}` },
        payload: { oldPassword: USER.password, newPassword: 'password-baru' },
      }),
      refresh(refreshToken),
    ]);
    expect(change.statusCode).toBe(200);
    expect(await activeSessions()).toBe(0);
    expect((await refresh(refreshToken)).statusCode).toBe(401);
  });
});
