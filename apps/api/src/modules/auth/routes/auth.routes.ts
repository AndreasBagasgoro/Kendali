import type { FastifyPluginAsync } from 'fastify';
import { loginSchema, refreshTokenSchema, registerSchema } from '@kendali/shared-schema';
import { parseBody } from '../../../core/validation/parse-body';
import * as authService from '../service/auth.service';

const authRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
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
    const input = parseBody(loginSchema, request.body);
    const { user, accessToken, refreshToken } = await authService.login({
      ...input,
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