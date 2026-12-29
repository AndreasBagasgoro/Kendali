import * as argon2 from 'argon2';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { AuthTable, RefreshTokensTable } from '../src/core/database/schema';
import { lockUserSessions, revokeAllUserTokens } from '../src/modules/auth/repository/auth.repository';
import { resetDb } from './db';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(() => resetDb());
afterAll(() => app.close());

const post = (path: string, payload: object) =>
  app.inject({ method: 'POST', url: `/api/v1${path}`, payload });

it('menolak karakter NUL, yang tidak bisa disimpan PostgreSQL', async () => {
  const res = await post('/auth/register', {
    email: 'budi@x.com',
    name: 'Bu\u0000di',
    password: 'password-lama',
  });
  expect(res.statusCode).toBe(400);
  expect(res.json().error.code).toBe('VALIDATION_ERROR');
});

it('tetap menerima teks biasa yang bertuliskan \\u0000', async () => {
  const res = await post('/auth/register', {
    email: 'budi@x.com',
    name: 'Bu\\u0000di',
    password: 'password-lama',
  });
  expect(res.statusCode).toBe(201);
});

it('login dengan password lama gagal bila password diganti pada saat yang sama', async () => {
  const email = 'budi@x.com';
  const registered = await post('/auth/register', { email, name: 'Budi', password: 'password-lama' });
  const { userId } = registered.json().data.user;
  const passwordHash = await argon2.hash('password-baru');

  // Penggantian password memegang kunci, sementara login sudah memeriksa password lama.
  let login: ReturnType<typeof post> | undefined;
  await db.transaction(async (tx) => {
    await lockUserSessions(userId, tx);
    login = post('/auth/login', { email, password: 'password-lama' });
    void login.then(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 700));
    await tx.update(AuthTable).set({ passwordHash }).where(eq(AuthTable.userId, userId));
    await revokeAllUserTokens(userId, tx);
  });

  expect((await login!).statusCode).toBe(401);
  const sessions = await db.select().from(RefreshTokensTable).where(eq(RefreshTokensTable.userId, userId));
  expect(sessions.every((session) => session.revokedAt !== null)).toBe(true);
});
