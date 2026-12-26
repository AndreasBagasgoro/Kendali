import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';
import { resetDb } from './db';

let app: FastifyInstance;
beforeAll(async () => {
  app = await buildApp(getConfig());
});
beforeEach(() => resetDb());
afterAll(() => app.close());

it.each(['logout', 'logout-all'])('%s dengan token yang tidak dikenal menjawab 401', async (path) => {
  const res = await app.inject({
    method: 'POST',
    url: `/api/v1/auth/${path}`,
    payload: { refreshToken: 'tidak-dikenal' },
  });
  expect(res.statusCode).toBe(401);
  expect(res.json().error.code).toBe('INVALID_TOKEN');
});
