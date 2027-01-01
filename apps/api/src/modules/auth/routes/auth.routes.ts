import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import {
  googleTokenSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from '@kendali/shared-schema';
import { AppError } from '../../../core/errors/app-error';
import { createLoginLimiter } from '../../../core/middleware/rate-limit';
import { parseBody } from '../../../core/validation/parse-body';
import * as authService from '../service/auth.service';
import webAuthRoutes from './web-auth.routes';

const authRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  const loginLimiter = createLoginLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

  async function login(request: FastifyRequest) {
    const input = parseBody(loginSchema, request.body);

    const attemptKey = `${input.email}|${request.ip}`;
    if (!loginLimiter.check(attemptKey)) {
      throw new AppError(
        429,
        'TOO_MANY_ATTEMPTS',
        'Terlalu banyak percobaan login. Coba lagi dalam 15 menit.',
      );
    }
    // Dihitung sebelum password diperiksa, supaya percobaan yang dikirim
    // bersamaan tidak bisa melewati batas. Login berhasil menghapus hitungan.
    loginLimiter.fail(attemptKey);

    const session = await authService.login({
      ...input,
      userAgent: request.headers['user-agent'],
      ipAddress: request.ip,
    });
    loginLimiter.reset(attemptKey);
    return session;
  }

  await fastify.register(webAuthRoutes, { prefix: '/web', login });

  fastify.post('/register', async (request, reply) => {
    const input = parseBody(registerSchema, request.body);
    const { user, accessToken, refreshToken } = await authService.register(input);

    return reply.code(201).send({
      success: true,
      data: {
        user: { userId: user.userId, email: user.email, name: user.name },
        accessToken,
        refreshToken,
      },
    });
  });

  fastify.post('/login', async (request) => {
    const { user, accessToken, refreshToken } = await login(request);

    return {
      success: true,
      data: {
        user: { userId: user.userId, email: user.email, name: user.name },
        accessToken,
        refreshToken,
      },
    };
  });

  fastify.post('/oauth/google', async (request) => {
    const { idToken } = parseBody(googleTokenSchema, request.body);
    const { user, accessToken, refreshToken } = await authService.loginWithGoogle(idToken, {
      userAgent: request.headers['user-agent'],
      ipAddress: request.ip,
    });

    return {
      success: true,
      data: {
        user: { userId: user.userId, email: user.email, name: user.name },
        accessToken,
        refreshToken,
      },
    };
  });

  fastify.post('/refresh', async (request) => {
    const { refreshToken } = parseBody(refreshTokenSchema, request.body);
    return { success: true, data: await authService.refresh(refreshToken) };
  });

  fastify.post('/logout', async (request) => {
    const { refreshToken } = parseBody(refreshTokenSchema, request.body);
    await authService.logout(refreshToken);
    return { success: true, data: { message: 'Logout berhasil' } };
  });

  fastify.post('/logout-all', async (request) => {
    const { refreshToken } = parseBody(refreshTokenSchema, request.body);
    await authService.logoutAll(refreshToken);
    return { success: true, data: { message: 'Berhasil logout dari semua perangkat' } };
  });
};

export default authRoutes;