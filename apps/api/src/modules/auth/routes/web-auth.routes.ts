import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { AppError } from '../../../core/errors/app-error';
import * as authService from '../service/auth.service';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from '../service/session-cookie';

interface WebAuthOptions {
  /** Login yang dipakai bersama aplikasi, supaya batas percobaannya satu. */
  login: (request: FastifyRequest) => ReturnType<typeof authService.login>;
}

/** Sesi untuk dashboard web: refresh token hanya ada di cookie, tidak pernah di isi balasan. */
const webAuthRoutes: FastifyPluginAsync<WebAuthOptions> = async (fastify, { login }): Promise<void> => {
  // Situs lain tidak bisa memasang header ini tanpa izin CORS, yang tidak pernah kita berikan di produksi.
  fastify.addHook('onRequest', async (request) => {
    if (request.headers['x-kendali-web'] !== '1') {
      throw new AppError(403, 'WEB_HEADER_REQUIRED', 'Permintaan ini hanya untuk dashboard web');
    }
  });

  fastify.post('/login', async (request, reply) => {
    const { user, accessToken, refreshToken } = await login(request);
    setSessionCookie(reply, refreshToken);
    return {
      success: true,
      data: { user: { userId: user.userId, email: user.email, name: user.name }, accessToken },
    };
  });

  fastify.post('/refresh', async (request, reply) => {
    try {
      const { accessToken, refreshToken } = await authService.refresh(readSessionCookie(request) ?? '');
      setSessionCookie(reply, refreshToken);
      return { success: true, data: { accessToken } };
    } catch (error) {
      // Gangguan server tidak boleh membuat pengguna keluar.
      if (error instanceof AppError) clearSessionCookie(reply);
      throw error;
    }
  });

  fastify.post('/logout', async (request, reply) => {
    const refreshToken = readSessionCookie(request);
    try {
      if (refreshToken) await authService.logout(refreshToken);
    } catch (error) {
      // Sesi yang sudah habis sama saja dengan sudah keluar.
      if (!(error instanceof AppError)) throw error;
    }
    clearSessionCookie(reply);
    return { success: true, data: { message: 'Logout berhasil' } };
  });
};

export default webAuthRoutes;
