import type { FastifyPluginAsync } from 'fastify';
import { createDebtSchema, paymentSchema, updateDebtSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as debtService from '../service/debt.service';
import * as paymentService from '../service/payment.service';

type WithId = { Params: { id: string } };

const debtRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    return { success: true, data: await debtService.getOpenDebts(request.user!.userId) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createDebtSchema, request.body);
    const { debt, isNew } = await debtService.createDebt(request.user!.userId, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: debt });
  });

  fastify.get<WithId>('/:id', async (request) => {
    return { success: true, data: await debtService.getDebt(request.user!.userId, request.params.id) };
  });

  fastify.put<WithId>('/:id', async (request) => {
    const input = parseBody(updateDebtSchema, request.body);
    return { success: true, data: await debtService.updateDebt(request.user!.userId, request.params.id, input) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await debtService.deleteDebt(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Utang berhasil dihapus' } };
  });

  fastify.post<WithId>('/:id/payments', async (request, reply) => {
    const input = parseBody(paymentSchema, request.body);
    const { debt, isNew } = await paymentService.addPayment(request.user!.userId, request.params.id, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: debt });
  });

  fastify.delete<{ Params: { id: string; paymentId: string } }>('/:id/payments/:paymentId', async (request) => {
    const { id, paymentId } = request.params;
    return { success: true, data: await paymentService.deletePayment(request.user!.userId, id, paymentId) };
  });
};

export default debtRoutes;
