import * as dotenv from 'dotenv';
dotenv.config(); // Harus paling atas sebelum import yang pakai process.env

import Fastify, { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { db } from './core/database/client';
import { sql } from 'drizzle-orm';
import { authRoutes } from './modules/auth';

// Menginisiasi instance Fastify dengan logger bawaan (Pino)
const app: FastifyInstance = Fastify({
  logger: process.env.NODE_ENV === 'production' ? true : {
    transport: {
      target: 'pino-pretty',
    },
  },
  ignoreTrailingSlash: true,  // /health dan /health/ dianggap sama
});

const startServer = async () => {
  try {
    // 1. Daftarkan Global Plugins (CORS)
    await app.register(cors, {
      origin: true, // Sesuaikan dengan domain frontend jika sudah di-deploy terpisah
      credentials: true,
    });

    // 2. Daftarkan Module Routes
    await app.register(authRoutes);

    // 3. Daftarkan API Routes health check
    app.get('/api/v1/health', async (_request: FastifyRequest, reply: FastifyReply) => {
      return reply.send({
        success: true,
        data: { message: 'Sistem Personal OS Kendali Berjalan Normal', timestamp: new Date() },
      });
    });

    // Cek koneksi database
    app.get('/api/v1/health/db', async (_request: FastifyRequest, reply: FastifyReply) => {
      try {
        await db.execute(sql`SELECT 1`);
        return reply.send({
          success: true,
          data: { database: 'connected', timestamp: new Date() },
        });
      } catch (error) {
        return reply.status(503).send({
          success: false,
          error: {
            code: 'DB_UNAVAILABLE',
            message: error instanceof Error ? error.message : 'Database connection failed',
          },
        });
      }
    });

    // 3. Konfigurasi Frontend Vite (HANYA BERJALAN SAAT PRODUCTION / DI DALAM DOCKER)
    if (process.env.NODE_ENV === 'production') {
      const frontendDistPath = path.join(__dirname, '../../web/dist');

      await app.register(fastifyStatic, {
        root: frontendDistPath,
        prefix: '/', // Frontend disajikan di rute utama
      });

      // 4. Global Error / Not Found Handler
      app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
        // Jika request berawalan /api, berarti user salah ketik endpoint API
        if (request.url.startsWith('/api/')) {
          reply.code(404).send({
            success: false,
            error: {
              code: 'NOT_FOUND',
              message: `Endpoint ${request.method} ${request.url} tidak ditemukan`,
            },
          });
        } else {
          // Jika request BUKAN /api (misal user ketik /dashboard atau refresh browser),
          // kembalikan file index.html agar React Router di frontend yang menanganinya.
          reply.sendFile('index.html');
        }
      });
    } else {
      // Handler 404 sederhana untuk mode Development (tanpa frontend statis)
      app.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
        reply.code(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
      });
    }

    // 5. Jalankan Server
    const port = Number(process.env.PORT) || 3000;
    
    // PERHATIAN: host '0.0.0.0' hukumnya WAJIB agar Docker tidak memblokir akses jaringan
    await app.listen({ port: port, host: '0.0.0.0' });

  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

// Eksekusi fungsi startup
startServer();