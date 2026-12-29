import type { FastifyPluginAsync } from 'fastify';
import { adjustBalanceSchema, createAccountSchema, updateAccountSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import type { Account } from '../repository/account.repository';
import * as accountService from '../service/account.service';

function toAccount(account: Account) {
  const { accountId, name, type, initialBalance, currentBalance, currency, isArchived } = account;
  return { accountId, name, type, initialBalance, currentBalance, currency, isArchived };
}

type WithId = { Params: { id: string } };

const accountRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    const accounts = await accountService.getAccounts(request.user!.userId);
    return { success: true, data: accounts.map(toAccount) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createAccountSchema, request.body);
    const account = await accountService.createAccount(request.user!.userId, input);
    return reply.code(201).send({ success: true, data: toAccount(account) });
  });

  fastify.patch<WithId>('/:id', async (request) => {
    const input = parseBody(updateAccountSchema, request.body);
    const account = await accountService.updateAccount(request.user!.userId, request.params.id, input);
    return { success: true, data: toAccount(account) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await accountService.deleteAccount(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Akun berhasil dihapus' } };
  });

  fastify.post<WithId>('/:id/adjust', async (request) => {
    const { actualBalance } = parseBody(adjustBalanceSchema, request.body);
    const account = await accountService.adjustBalance(
      request.user!.userId,
      request.params.id,
      actualBalance,
    );
    return { success: true, data: toAccount(account) };
  });
};

export default accountRoutes;
