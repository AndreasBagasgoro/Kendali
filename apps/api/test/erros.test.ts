import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { registerErrorHandler } from '../src/core/errors/error-handler';
import { resetDb } from './db';

const JSON_HEADER = { 'content-type': 'application/json' };

describe('validasi input', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildApp(getConfig());
  });
  beforeEach(() => resetDb());
  afterAll(() => app.close());

  const register = (payload?: string) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      headers: payload === undefined ? {} : JSON_HEADER,
      payload,
    });

  it.each([
    ['tanpa body', undefined],
    ['body null', 'null'],
    ['JSON rusak', '{"email":'],
    ['password 7 karakter', '{"email":"a@b.com","name":"Budi","password":"1234567"}'],
    ['email tidak valid', '{"email":"bukan-email","name":"Budi","password":"12345678"}'],
  ])('register %s menjawab 400', async (_nama, payload) => {
    const res = await register(payload);
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
  });

  it('menyimpan email dalam huruf kecil', async () => {
    const res = await register('{"email":" Budi@X.com ","name":"Budi","password":"12345678"}');
    expect(res.statusCode).toBe(201);
    expect(res.json().data.user.email).toBe('budi@x.com');
  });

  it.each([
    ['data kosong', {}],
    ['zona waktu salah', { timezone: 'Mars/Base' }],
  ])('PATCH /users/me dengan %s menjawab 400', async (_nama, payload) => {
    const user = await register('{"email":"budi@x.com","name":"Budi","password":"12345678"}');
    const res = await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me',
      headers: { authorization: `Bearer ${user.json().data.accessToken}` },
      payload,
    });
    expect(res.statusCode).toBe(400);
  });
});

it('error tak terduga tidak membocorkan pesan aslinya', async () => {
  const app = Fastify();
  registerErrorHandler(app);
  app.get('/rusak', async () => {
    throw new Error('password database: rahasia');
  });

  const res = await app.inject('/rusak');
  expect(res.statusCode).toBe(500);
  expect(res.json().error.code).toBe('INTERNAL_ERROR');
  expect(res.body).not.toContain('rahasia');
});