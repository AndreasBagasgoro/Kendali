import { usersTable } from '../../modules/users/schema/users.schema';
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/zod';

export const insertUserSchema = createInsertSchema(usersTable);
export const selectUserSchema = createSelectSchema(usersTable);