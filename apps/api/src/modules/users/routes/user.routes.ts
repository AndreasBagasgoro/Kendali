import type { FastifyPluginAsync } from 'fastify';
import {
  changePasswordSchema,
  googleTokenSchema,
  identityProviderSchema,
  linkPasswordSchema,
  updateProfileSchema,
} from '@kendali/shared-schema';
import { AppError } from '../../../core/errors/app-error';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as userService from '../service/user.service';

type User = NonNullable<Awaited<ReturnType<typeof userService.getUserById>>>;

function toProfile(user: User | null | undefined) {
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }
  const { userId, email, name, avatarUrl, currency, timezone } = user;
  return { userId, email, name, avatarUrl, currency, timezone };
}

const userRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/me', async (request) => {
    const user = await userService.getUserById(request.user!.userId);
    return { success: true, data: toProfile(user) };
  });

  fastify.patch('/me', async (request) => {
    const input = parseBody(updateProfileSchema, request.body);
    const user = await userService.updateUserProfile(request.user!.userId, input);
    return { success: true, data: toProfile(user) };
  });

  fastify.patch('/me/password', async (request) => {
    const input = parseBody(changePasswordSchema, request.body);
    await userService.changeUserPassword(
      request.user!.userId,
      input.oldPassword,
      input.newPassword,
    );
    return { success: true, data: { message: 'Password berhasil diubah' } };
  });

  fastify.get('/me/identities', async (request) => {
    return { success: true, data: await userService.getUserIdentities(request.user!.userId) };
  });

  fastify.post('/me/identities/password', async (request) => {
    const { password } = parseBody(linkPasswordSchema, request.body);
    await userService.linkPasswordProvider(request.user!.userId, password);
    return { success: true, data: { message: 'Akun berhasil terhubung dengan password' } };
  });

  fastify.post('/me/identities/google', async (request) => {
    const { idToken } = parseBody(googleTokenSchema, request.body);
    await userService.linkGoogleProvider(request.user!.userId, idToken);
    return { success: true, data: { message: 'Akun berhasil terhubung dengan Google' } };
  });

  fastify.delete<{ Params: { provider: string } }>('/me/identities/:provider', async (request) => {
    const provider = parseBody(identityProviderSchema, request.params.provider);
    await userService.unlinkProvider(request.user!.userId, provider);
    return { success: true, data: { message: 'Metode login berhasil dilepas' } };
  });
};

export default userRoutes;