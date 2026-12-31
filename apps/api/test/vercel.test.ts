import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import handler from '../src/vercel';
import { resetDb } from './db';

// Vercel memanggil handler ini untuk setiap permintaan, tanpa listen().
let server: Server;
let api: string;
beforeAll(async () => {
  server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
beforeEach(() => resetDb());
afterAll(() => new Promise((resolve) => server.close(resolve)));

it('menjawab permintaan bersamaan sejak permintaan pertama', async () => {
  const replies = await Promise.all(['/health', '/health/db', '/accounts'].map((path) => fetch(api + path)));
  expect(replies.map((reply) => reply.status)).toEqual([200, 200, 401]);
});

it('meneruskan isi dan token permintaan', async () => {
  const registered = await fetch(`${api}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Budi', email: 'budi@x.com', password: 'password-budi' }),
  });
  expect(registered.status).toBe(201);
  const { data } = (await registered.json()) as { data: { accessToken: string } };
  const me = await fetch(`${api}/users/me`, { headers: { authorization: `Bearer ${data.accessToken}` } });
  expect(await me.json()).toMatchObject({ data: { email: 'budi@x.com' } });
});
