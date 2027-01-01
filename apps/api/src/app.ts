import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { sql } from 'drizzle-orm';
import type { AppConfig } from './core/config';
import { db } from './core/database/client';
import authRoutes from './modules/auth/routes/auth.routes';
import contactRoutes from './modules/debt/routes/contact.routes';
import debtRoutes from './modules/debt/routes/debt.routes';
import splitRoutes from './modules/debt/routes/split.routes';
import reportRoutes from './modules/dashboard/routes/analytics.routes';
import accountRoutes from './modules/finance/routes/account.routes';
import categoryRoutes from './modules/finance/routes/category.routes';
import transactionRoutes from './modules/finance/routes/transaction.routes';
import habitRoutes from './modules/habit/routes/habit.routes';
import userRoutes from './modules/users/routes/user.routes';
import { registerErrorHandler } from './core/errors/error-handler';
import { registerDevCors } from './core/middleware/dev-cors';

const API_PREFIX = '/api/v1';

function loggerOptions(config: AppConfig): FastifyServerOptions['logger'] {
  if (process.env.NODE_ENV === 'test') return false;
  return {
    serializers: {
      // Query string dibuang karena bisa memuat data pribadi.
      req: (request) => ({
        method: request.method,
        url: request.url.split('?')[0],
        remoteAddress: request.ip,
      }),
    },
    ...(config.isProduction ? {} : { transport: { target: 'pino-pretty' } }),
  };
}

export async function buildApp(config: AppConfig): Promise<FastifyInstance> {
  const app = Fastify({
    logger: loggerOptions(config),
    routerOptions: { ignoreTrailingSlash: true },
  });

  registerErrorHandler(app);
  if (!config.isProduction) registerDevCors(app);
  app.setNotFoundHandler((request, reply) => {
    return reply.code(404).send({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: `Endpoint ${request.method} ${request.url.split('?')[0]} tidak ditemukan`,
      },
    });
  });

  await app.register(authRoutes, { prefix: `${API_PREFIX}/auth` });
  await app.register(userRoutes, { prefix: `${API_PREFIX}/users` });
  await app.register(accountRoutes, { prefix: `${API_PREFIX}/accounts` });
  await app.register(categoryRoutes, { prefix: `${API_PREFIX}/categories` });
  await app.register(transactionRoutes, { prefix: `${API_PREFIX}/transactions` });
  await app.register(reportRoutes, { prefix: `${API_PREFIX}/reports` });
  await app.register(contactRoutes, { prefix: `${API_PREFIX}/contacts` });
  await app.register(debtRoutes, { prefix: `${API_PREFIX}/debts` });
  await app.register(splitRoutes, { prefix: `${API_PREFIX}/splits` });
  await app.register(habitRoutes, { prefix: `${API_PREFIX}/habits` });

  app.get(`${API_PREFIX}/health`, async () => ({
    success: true,
    data: { message: 'Sistem Personal OS Kendali Berjalan Normal', timestamp: new Date() },
  }));

  app.get(`${API_PREFIX}/health/db`, async (request, reply) => {
    try {
      await db.execute(sql`SELECT 1`);
      return { success: true, data: { database: 'connected', timestamp: new Date() } };
    } catch (error) {
      request.log.error(error);
      return reply.code(503).send({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database tidak dapat dihubungi' },
      });
    }
  });

  return app;
}
