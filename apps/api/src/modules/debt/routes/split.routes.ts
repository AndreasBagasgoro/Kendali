import type { FastifyPluginAsync } from 'fastify';
import { createSplitSchema, splitInputSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as splitService from '../service/split.service';

type WithId = { Params: { id: string } };

const splitRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createSplitSchema, request.body);
    const { split, isNew } = await splitService.createSplit(request.user!.userId, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: split });
  });

  fastify.get<WithId>('/:id', async (request) => {
    return { success: true, data: await splitService.getSplit(request.user!.userId, request.params.id) };
  });

  fastify.put<WithId>('/:id', async (request) => {
    const input = parseBody(splitInputSchema, request.body);
    return { success: true, data: await splitService.updateSplit(request.user!.userId, request.params.id, input) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await splitService.deleteSplit(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Split bill berhasil dihapus' } };
  });
};

export default splitRoutes;
