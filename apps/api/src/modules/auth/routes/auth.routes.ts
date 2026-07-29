import { type FastifyPluginAsync } from 'fastify';
import * as authService from '../service/auth.service';

const authRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {

  // POST /register
  fastify.post('/register', async (request, reply) => {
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

  // POST /login
  fastify.post('/login', async (request, reply) => {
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

  // GET /oauth/google (Callback Endpoint untuk @fastify/oauth2)
  fastify.get('/oauth/google', async (request, reply) => {
    try {
      const token = await fastify.Kendali.getAccessTokenFromAuthorizationCodeFlow(request);
      const ipAddress = request.ip;
      const userAgent = request.headers['user-agent'];
      
      const result = await authService.googleCallbackHandler(token, ipAddress, userAgent);

      return reply.send({
        success: true,
        message: 'Login Google berhasil',
        data: result
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({
        success: false,
        error: { code: err.code || 'OAUTH_FAILED', message: err.message || 'Gagal login dengan Google' }
      });
    }
  });

  // POST /refresh
  fastify.post('/refresh', async (request, reply) => {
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

  // POST /logout
  fastify.post('/logout', async (request, reply) => {
    try {
      const { refreshToken } = request.body as { refreshToken: string };
      await authService.logout(refreshToken);
      return reply.send({ success: true, message: 'Logout berhasil' });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

  // POST /logout-all
  fastify.post('/logout-all', async (request, reply) => {
    try {
      const { refreshToken } = request.body as { refreshToken: string };
      await authService.logoutAll(refreshToken);
      return reply.send({ success: true, message: 'Berhasil logout dari semua device' });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

};

export default authRoutes;
