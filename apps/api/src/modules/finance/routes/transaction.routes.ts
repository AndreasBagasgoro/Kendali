import type { FastifyPluginAsync } from 'fastify';
import { createTransactionSchema, transactionInputSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import type { Transaction } from '../repository/transaction.repository';
import * as transactionService from '../service/transaction.service';

function toTransaction(transaction: Transaction) {
  const { transactionId, type, accountId, categoryId, amount, feeAmount, note, txDate } = transaction;
  return { transactionId, type, accountId, categoryId, amount, feeAmount, note, txDate };
}

type WithId = { Params: { id: string } };

const transactionRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createTransactionSchema, request.body);
    const { transaction, isNew } = await transactionService.createTransaction(request.user!.userId, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: toTransaction(transaction) });
  });

  fastify.get<WithId>('/:id', async (request) => {
    const transaction = await transactionService.getTransaction(request.user!.userId, request.params.id);
    return { success: true, data: toTransaction(transaction) };
  });

  fastify.put<WithId>('/:id', async (request) => {
    const input = parseBody(transactionInputSchema, request.body);
    const transaction = await transactionService.updateTransaction(
      request.user!.userId,
      request.params.id,
      input,
    );
    return { success: true, data: toTransaction(transaction) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await transactionService.deleteTransaction(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Transaksi berhasil dihapus' } };
  });
};

export default transactionRoutes;
