import { FastifyRequest, FastifyReply } from 'fastify';
import { verifyAccessToken } from '../../modules/auth';

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      userId: string;
    };
  }
}
export const requireAuth = async (request: FastifyRequest, reply: FastifyReply) => {
  const authHeader = request.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.status(401).send({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Akses ditolak. Token otentikasi tidak ditemukan.',
      },
    });
  }

  const token = authHeader.substring(7); 

  try {
   
    const payload = verifyAccessToken(token);
  
    request.user = {
      userId: payload.sub,
    };
  } catch (error: any) {
    let message = 'Token otentikasi tidak valid.';
    if (error.name === 'TokenExpiredError') {
      message = 'Sesi telah kedaluwarsa. Silahkan login kembali atau gunakan refresh token.';
    }

    return reply.status(401).send({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message,
      },
    });
  }
};
