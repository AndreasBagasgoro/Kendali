import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app';
import { getConfig } from './core/config';

let starting: Promise<FastifyInstance> | undefined;

async function start(): Promise<FastifyInstance> {
  const app = await buildApp(getConfig());
  await app.ready();
  return app;
}

/** Pintu masuk di Vercel, pengganti `server.ts`: Vercel yang menerima koneksi, bukan Fastify. */
export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  starting ??= start();
  const app = await starting;
  app.server.emit('request', request, response);
}
