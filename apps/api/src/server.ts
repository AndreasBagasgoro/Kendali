import { buildApp } from './app';
import { getConfig } from './core/config';
import { closeDb } from './core/database/client';

async function startServer(): Promise<void> {
  const config = getConfig();
  const app = await buildApp(config);
  app.addHook('onClose', closeDb);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      void app.close().then(() => process.exit(0));
    });
  }

  await app.listen({ port: config.port, host: '0.0.0.0' });
}

startServer().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
