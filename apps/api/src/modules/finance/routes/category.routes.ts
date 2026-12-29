import type { FastifyPluginAsync } from 'fastify';
import { createCategorySchema, deleteCategorySchema, updateCategorySchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import type { Category } from '../repository/category.repository';
import * as categoryService from '../service/category.service';

function toCategory(category: Category) {
  const { categoryId, name, type, icon, color, isDefault } = category;
  return { categoryId, name, type, icon, color, isDefault };
}

type WithId = { Params: { id: string } };

const categoryRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    const categories = await categoryService.getCategories(request.user!.userId);
    return { success: true, data: categories.map(toCategory) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(createCategorySchema, request.body);
    const category = await categoryService.createCategory(request.user!.userId, input);
    return reply.code(201).send({ success: true, data: toCategory(category) });
  });

  fastify.patch<WithId>('/:id', async (request) => {
    const input = parseBody(updateCategorySchema, request.body);
    const category = await categoryService.updateCategory(request.user!.userId, request.params.id, input);
    return { success: true, data: toCategory(category) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    const { moveTo } = parseBody(deleteCategorySchema, request.query);
    await categoryService.deleteCategory(request.user!.userId, request.params.id, moveTo);
    return { success: true, data: { message: 'Kategori berhasil dihapus' } };
  });
};

export default categoryRoutes;
