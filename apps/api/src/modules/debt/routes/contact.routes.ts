import type { FastifyPluginAsync } from 'fastify';
import { contactSchema } from '@kendali/shared-schema';
import { requireAuth } from '../../../core/middleware/auth';
import { parseBody } from '../../../core/validation/parse-body';
import * as contactService from '../service/contact.service';

type WithId = { Params: { id: string } };

const contactRoutes: FastifyPluginAsync = async (fastify): Promise<void> => {
  fastify.addHook('preHandler', requireAuth);

  fastify.get('/', async (request) => {
    return { success: true, data: await contactService.getContacts(request.user!.userId) };
  });

  fastify.post('/', async (request, reply) => {
    const input = parseBody(contactSchema, request.body);
    const contact = await contactService.createContact(request.user!.userId, input);
    return reply.code(201).send({ success: true, data: contact });
  });

  fastify.get<WithId>('/:id', async (request) => {
    return { success: true, data: await contactService.getContact(request.user!.userId, request.params.id) };
  });

  fastify.patch<WithId>('/:id', async (request) => {
    const input = parseBody(contactSchema, request.body);
    return { success: true, data: await contactService.renameContact(request.user!.userId, request.params.id, input) };
  });

  fastify.delete<WithId>('/:id', async (request) => {
    await contactService.deleteContact(request.user!.userId, request.params.id);
    return { success: true, data: { message: 'Teman berhasil dihapus' } };
  });
};

export default contactRoutes;
