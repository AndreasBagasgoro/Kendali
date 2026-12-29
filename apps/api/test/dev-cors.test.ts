import { expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { getConfig } from '../src/core/config';

async function preflight(origin: string, isProduction = false) {
  const app = await buildApp({ ...getConfig(), isProduction });
  try {
    return await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/auth/login',
      headers: { origin, 'access-control-request-method': 'POST' },
    });
  } finally {
    await app.close();
  }
}

it('mengizinkan browser di localhost saat pengembangan', async () => {
  for (const origin of ['http://localhost:8081', 'http://127.0.0.1:8090']) {
    const res = await preflight(origin);
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(origin);
    expect(res.headers['access-control-allow-headers']).toContain('authorization');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  }
});

it('jawaban error juga bisa dibaca browser di localhost', async () => {
  const app = await buildApp(getConfig());
  const res = await app.inject({
    url: '/api/v1/users/me',
    headers: { origin: 'http://localhost:8081' },
  });
  await app.close();
  expect(res.statusCode).toBe(401);
  expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8081');
});

it('menolak alamat lain, dan menolak localhost di produksi', async () => {
  for (const res of [
    await preflight('https://situs-lain.com'),
    await preflight('http://localhost.situs-lain.com:8081'),
    await preflight('http://localhost:8081', true),
  ]) {
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  }
});
