import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getConfig, loadConfig } from '../src/core/config';
import { buildApp } from '../src/app';
import { resetDb } from './db';

const env = {
  DATABASE_URL: 'postgresql://u:p@localhost/x',
  JWT_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('menolak JWT_SECRET yang kosong', () => {
    expect(() => loadConfig({ ...env, JWT_SECRET: undefined })).toThrow(/JWT_SECRET/);
  });

  it('menolak JWT_SECRET kurang dari 32 karakter', () => {
    expect(() => loadConfig({ ...env, JWT_SECRET: 'x'.repeat(31) })).toThrow(/JWT_SECRET/);
  });

  it('menolak DATABASE_URL yang kosong', () => {
    expect(() => loadConfig({ ...env, DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
  });

  it('memakai port 3000 bila PORT tidak diisi', () => {
    expect(loadConfig(env).port).toBe(3000);
  });
});

describe('resetDb', () => {
  it('menolak database tanpa akhiran _test', async () => {
    await expect(resetDb('postgresql://u:p@localhost/kendali_db')).rejects.toThrow(/_test/);
  });
});

describe('aplikasi', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildApp(getConfig());
  });
  afterAll(() => app.close());

  it('GET /health menjawab 200', async () => {
    const res = await app.inject('/api/v1/health');
    expect(res.statusCode).toBe(200);
    expect(res.json().success).toBe(true);
  });

  it('GET /health/db terhubung ke database', async () => {
    const res = await app.inject('/api/v1/health/db');
    expect(res.statusCode).toBe(200);
  });

  it('endpoint yang tidak ada menjawab 404 NOT_FOUND', async () => {
    const res = await app.inject('/api/v1/tidak-ada');
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });
});
