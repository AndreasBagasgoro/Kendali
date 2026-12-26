import type { FastifyError, FastifyInstance } from 'fastify';
import { AppError } from './app-error';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError | AppError, request, reply) => {
    // Error yang sengaja kita lempar: pesannya aman untuk pengguna.
    if (error instanceof AppError) {
      return reply
        .code(error.statusCode)
        .send({ success: false, error: { code: error.code, message: error.message } });
    }

    // Error dari Fastify karena permintaan salah, misalnya JSON rusak.
    const status = error.statusCode ?? 500;
    if (status >= 400 && status < 500) {
      return reply.code(status).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Permintaan tidak valid' },
      });
    }

    // Sisanya tidak terduga: catat di log, jangan bocorkan ke pengguna.
    request.log.error(error);
    return reply.code(500).send({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server' },
    });
  });
}