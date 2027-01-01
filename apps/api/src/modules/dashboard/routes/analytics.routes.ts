import type { FastifyPluginAsync } from 'fastify';
import { monthlyReportSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as analyticsService from '../service/analytics.service';

const analyticsRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/monthly', async (request) => {
    const { month } = parseBody(monthlyReportSchema, request.query);
    return { success: true, data: await analyticsService.getMonthlyReport(request.user!.userId, month) };
  });
};

export default analyticsRoutes;
