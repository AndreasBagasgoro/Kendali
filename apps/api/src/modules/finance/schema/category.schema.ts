import { sql } from 'drizzle-orm';
import { pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const categoryTypeEnum = pgEnum('category_type', ['income', 'expense']);

export const categoriesTable = pgTable('categories', (t) => ({
    categoryId: t.uuid('category_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name: t.varchar('name', { length: 100 }).notNull(),
    type: categoryTypeEnum('type').notNull(),
    icon: t.varchar('icon', { length: 50 }),
    color: t.varchar('color', { length: 20 }),
    isDefault: t.boolean('is_default').default(false).notNull(),
    createdAt:  t.timestamp('created_at').defaultNow().notNull(),
    updatedAt:  t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    uniqueIndex('categories_name_unique').on(table.userId, table.type, sql`lower(${table.name})`),
]);
