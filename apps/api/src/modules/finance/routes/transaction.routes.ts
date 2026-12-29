import type { FastifyPluginAsync } from 'fastify';
import {
  createTransactionSchema,
  listTransactionsSchema,
  summarySchema,
  transactionInputSchema,
} from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as transactionService from '../service/transaction.service';

type WithId = { Params: { id: string } };

const transactionRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    const filter = parseBody(listTransactionsSchema, request.query);
    return { success: true, data: await transactionService.getTransactions(request.user!.userId, filter) };
  });

  fastify.get('/summary', async (request) => {
    const period = parseBody(summarySchema, request.query);
    return { success: true, data: await transactionService.getSummary(request.user!.userId, period) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createTransactionSchema, request.body);
    const { transaction, isNew } = await transactionService.createTransaction(request.user!.userId, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: transaction });
  });

  fastify.get<WithId>('/:id', async (request) => {
    const transaction = await transactionService.getTransaction(request.user!.userId, request.params.id);
    return { success: true, data: transaction };
  });

  fastify.put<WithId>('/:id', async (request) => {
    const input = parseBody(transactionInputSchema, request.body);
    const transaction = await transactionService.updateTransaction(
      request.user!.userId,
      request.params.id,
      input,
    );
    return { success: true, data: transaction };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await transactionService.deleteTransaction(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Transaksi berhasil dihapus' } };
  });
};

export default transactionRoutes;
