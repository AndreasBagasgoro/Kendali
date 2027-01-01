import type { FastifyReply, FastifyRequest } from 'fastify';
import { getConfig } from '../../../core/config';
import { REFRESH_TOKEN_EXPIRY_DAYS } from './auth.service';

const NAME = 'kendali_refresh';
/** Cookie hanya dikirim ke endpoint sesi web, tidak ke seluruh API. */
const PATH = '/api/v1/auth/web';

function write(reply: FastifyReply, value: string, maxAge: number): void {
  const secure = getConfig().isProduction ? '; Secure' : '';
  reply.header(
    'set-cookie',
    `${NAME}=${value}; Path=${PATH}; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`,
  );
}

export const setSessionCookie = (reply: FastifyReply, refreshToken: string): void =>
  write(reply, refreshToken, REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60);

export const clearSessionCookie = (reply: FastifyReply): void => write(reply, '', 0);

export function readSessionCookie(request: FastifyRequest): string | null {
  const cookies = (request.headers.cookie ?? '').split(';').map((cookie) => cookie.trim());
  const found = cookies.find((cookie) => cookie.startsWith(`${NAME}=`));
  return found?.slice(NAME.length + 1) || null;
}
