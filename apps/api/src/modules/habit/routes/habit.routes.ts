import type { FastifyPluginAsync } from 'fastify';
import {
  createHabitSchema,
  dateSchema,
  habitLogSchema,
  monthSchema,
  updateHabitSchema,
} from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as habitLogService from '../service/habit-log.service';
import * as habitService from '../service/habit.service';

type WithId = { Params: { id: string } };
type WithDate = { Params: { id: string; date: string } };

const habitRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    return { success: true, data: await habitService.getHabits(request.user!.userId) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createHabitSchema, request.body);
    const { habit, isNew } = await habitService.createHabit(request.user!.userId, input);
    return reply.code(isNew ? 201 : 200).send({ success: true, data: habit });
  });

  fastify.patch<WithId>('/:id', async (request) => {
    const input = parseBody(updateHabitSchema, request.body);
    return { success: true, data: await habitService.updateHabit(request.user!.userId, request.params.id, input) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await habitService.deleteHabit(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Habit berhasil dihapus' } };
  });

  fastify.get<WithId>('/:id/days', async (request) => {
    const { month } = parseBody(monthSchema, request.query);
    return { success: true, data: await habitService.getHabitDays(request.user!.userId, request.params.id, month) };
  });

  fastify.put<WithDate>('/:id/logs/:date', async (request) => {
    const { id, date: rawDate } = request.params;
    const date = parseBody(dateSchema, rawDate);
    const { status } = parseBody(habitLogSchema, request.body);
    return { success: true, data: await habitLogService.setLog(request.user!.userId, id, { date, status }) };
  });

  fastify.delete<WithDate>('/:id/logs/:date', async (request) => {
    const { id, date: rawDate } = request.params;
    const date = parseBody(dateSchema, rawDate);
    return { success: true, data: await habitLogService.removeLog(request.user!.userId, id, date) };
  });
};

export default habitRoutes;
