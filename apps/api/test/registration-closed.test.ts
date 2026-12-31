import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig, loadConfig } from '../src/core/config';
import { db } from '../src/core/database/client';
import { usersTable } from '../src/core/database/schema';
import { resetDb } from './db';

// `idToken` di tes ini langsung berisi email pemilik akun Google.
vi.mock('../src/modules/auth/service/google-verifier', () => ({
  verifyGoogleIdToken: async (email: string) => ({
    providerUserId: `g-${email}`,
    email,
    emailVerified: true,
    name: 'Google',
    avatarUrl: '',
  }),
}));

describe('REGISTRATION_OPEN', () => {
  const isOpen = (NODE_ENV: string, REGISTRATION_OPEN?: string) =>
    loadConfig({
      DATABASE_URL: 'postgresql://u:p@localhost/x',
      JWT_SECRET: 'x'.repeat(32),
      NODE_ENV,
      REGISTRATION_OPEN,
    }).isRegistrationOpen;

  it.each([
    ['production', undefined, false],
    ['production', '', false],
    ['production', 'false', false],
    ['production', 'ya', false],
    ['production', 'true', true],
    ['development', undefined, true],
    ['development', '', true],
    ['development', 'false', false],
  ])('%s dengan nilai %s: terbuka = %s', (nodeEnv, value, expected) => {
    expect(isOpen(nodeEnv, value)).toBe(expected);
  });
});

describe('pendaftaran ditutup', () => {
  const config = getConfig();
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildApp(config);
  });
  beforeEach(async () => {
    await resetDb();
    config.isRegistrationOpen = true;
    await register('budi@x.com');
    config.isRegistrationOpen = false;
  });
  afterEach(() => {
    config.isRegistrationOpen = true;
  });
  afterAll(() => app.close());

  const post = (path: string, payload: object) => app.inject({ method: 'POST', url: `/api/v1/auth${path}`, payload });
  const password = 'password-budi';
  const register = (email: string) => post('/register', { email, name: 'Budi', password });
  const google = (email: string) => post('/oauth/google', { idToken: email });
  const closed = {
    success: false,
    error: { code: 'REGISTRATION_CLOSED', message: 'Pendaftaran sedang ditutup' },
  };

  it.each([
    ['email baru', () => register('ani@x.com')],
    ['email yang sudah terdaftar', () => register('budi@x.com')],
    ['akun Google baru', () => google('ani@x.com')],
  ])('menolak %s tanpa membuat pengguna', async (_name, attempt) => {
    const res = await attempt();
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual(closed);
    expect(await db.select().from(usersTable)).toHaveLength(1);
  });

  it('pengguna lama tetap bisa masuk dengan password dan Google', async () => {
    expect((await post('/login', { email: 'budi@x.com', password })).statusCode).toBe(200);
    // Pertama menautkan lewat email, kedua memakai tautannya.
    expect((await google('budi@x.com')).statusCode).toBe(200);
    expect((await google('budi@x.com')).statusCode).toBe(200);
  });
});
