import { type FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../../../core/middleware/auth';
import * as userService from '../service/user.service';

const userRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  
  // GET /me (protected)
  fastify.get('/me', { preHandler: [requireAuth] }, async (request, reply) => {
    try {
      // request.user dijamin ada karena middleware requireAuth
      const userId = request.user!.userId;
      const user = await userService.getUserById(userId);
      
      if (!user) {
        return reply.status(404).send({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User tidak ditemukan' } });
      }

      return reply.send({
        success: true,
        message: 'Profil user berhasil diambil',
        data: { 
          userId: user.userId, 
          email: user.email, 
          name: user.name, 
          currency: user.currency, 
          timezone: user.timezone
         
        },
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ 
        success: false, 
        error: { code: err.code || 'INTERNAL_ERROR', message: err.message } 
      });
    }
  });

  fastify.patch('/me', { preHandler: [requireAuth] }, async (request, reply) => {
    try {
      const userId = request.user!.userId;
      const {name,avatarUrl,currency,timezone} = request.body as { name: string, avatarUrl: string, currency: string, timezone: string }
      const updateUser = await userService.updateUserProfile(userId, {name,avatarUrl,currency,timezone});

       if (!userId) {
        return reply.status(404).send({ success: false, error: { code: 'USER_NOT_FOUND', message: 'User tidak ditemukan' } });
      }

      return reply.send({
        success: true,
        message: 'Profil user berhasil diupdate',
        data: { 
          userId: updateUser.userId, 
          email: updateUser.email, 
          name: updateUser.name, 
          currency: updateUser.currency, 
          timezone: updateUser.timezone
        },
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ 
        success: false, 
        error: { code: err.code || 'INTERNAL_ERROR', message: err.message } 
      });
    }


    
  });

  // PATCH /me/password (protected)
  fastify.patch('/me/password', { preHandler: [requireAuth] }, async (request, reply) => {
    try {
      const userId = request.user!.userId;
      const { oldPassword, newPassword } = request.body as { oldPassword: string; newPassword: string };

      if (!oldPassword || !newPassword) {
        return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'oldPassword dan newPassword wajib diisi' } });
      }
      if (newPassword.length < 8) {
        return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Password baru minimal 8 karakter' } });
      }

      // Memanggil fungsi dari Service miliknya sendiri (Users)
      // Nanti Service Users yang akan berkoordinasi dengan Service Auth
      await userService.changeUserPassword(userId, oldPassword, newPassword);
      return reply.send({ success: true, data: { message: 'Password berhasil diubah' } });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ success: false, error: { code: err.code, message: err.message } });
    }
  });

  // GET /me/identities (protected)
  fastify.get('/me/identities', { preHandler: [requireAuth] }, async (request, reply) => {
    try {
      const userId = request.user!.userId;
      const providers = await userService.getUserIdentities(userId);
      
      return reply.send({
        success: true,
        message: 'Daftar metode login berhasil diambil',
        data: providers, // misal: ['password', 'google']
      });
    } catch (err: any) {
      return reply.status(err.statusCode || 500).send({ 
        success: false, 
        error: { code: err.code || 'INTERNAL_ERROR', message: err.message } 
      });
    }
  });
   
  fastify.post('/me/identitites/google', { preHandler: [requireAuth] }, async (request, reply) => {

  });
  
  fastify.post('/me/identitites/password', { preHandler: [requireAuth] }, async (request, reply) => {

  });


};

export default userRoutes;
