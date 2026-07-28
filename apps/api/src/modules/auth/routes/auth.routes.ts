import { type FastifyPluginAsync } from 'fastify';
import * as authService from '../service/auth.service';

const authRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {

  // POST /api/v1/auth/register
  fastify.post('/api/v1/auth/register', async (request, reply) => {
    const { email, name, password } = request.body as { email: string; name: string; password: string };

    if (!email || !password || !name) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Email, name, dan password wajib diisi' } });
    }
    if (password.length < 8) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Password minimal 8 karakter' } });
    }

    try {
      const result = await authService.register({ email, name, password });
      return reply.status(201).send({
        success: true,
        data: {
          user: { userId: result.user.userId, email: result.user.email, name: result.user.name },
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

  // POST /api/v1/auth/login
  fastify.post('/api/v1/auth/login', async (request, reply) => {
    const { email, password } = request.body as { email: string; password: string };

    if (!email || !password) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Email dan password wajib diisi' } });
    }

    try {
      const result = await authService.login({
        email,
        password,
        userAgent: request.headers['user-agent'],
        ipAddress: request.ip,
      });
      return reply.send({
        success: true,
        data: {
          user: { userId: result.user.userId, email: result.user.email, name: result.user.name },
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

  // POST /api/v1/auth/refresh
  fastify.post('/api/v1/auth/refresh', async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken: string };

    if (!refreshToken) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'refreshToken wajib diisi' } });
    }

    try {
      const result = await authService.refresh(refreshToken);
      return reply.send({ success: true, data: result });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

  // POST /api/v1/auth/logout
  fastify.post('/api/v1/auth/logout', async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken: string };
    if (refreshToken) {
      await authService.logout(refreshToken);
    }
    return reply.send({ success: true, data: { message: 'Logged out' } });
  });

  // GET /api/v1/users/me (protected)
  fastify.get('/api/v1/users/me', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'Token tidak ditemukan' } });
    }

    try {
      const payload = authService.verifyAccessToken(authHeader.slice(7));
      const user = await authService.getProfile(payload.sub);
      return reply.send({
        success: true,
        data: { userId: user.userId, email: user.email, name: user.name, currency: user.currency, timezone: user.timezone },
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 401).send({ success: false, error: { code: err.code || 'UNAUTHORIZED', message: err.message } });
    }
  });

  // PATCH /api/v1/users/me/password (protected)
  fastify.patch('/api/v1/users/me/password', async (request, reply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.status(401).send({ success: false, error: { code: 'UNAUTHORIZED', message: 'Token tidak ditemukan' } });
    }

    try {
      const payload = authService.verifyAccessToken(authHeader.slice(7));
      const { oldPassword, newPassword } = request.body as { oldPassword: string; newPassword: string };

      if (!oldPassword || !newPassword) {
        return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'oldPassword dan newPassword wajib diisi' } });
      }
      if (newPassword.length < 8) {
        return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Password baru minimal 8 karakter' } });
      }

      await authService.changePassword(payload.sub, oldPassword, newPassword);
      return reply.send({ success: true, data: { message: 'Password berhasil diubah' } });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

};

export default authRoutes;
