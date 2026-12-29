import { sql } from 'drizzle-orm';
import { index, pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const accountTypeEnum = pgEnum('account_type', ['cash', 'bank', 'ewallet', 'other']);

export const accountsTable = pgTable('accounts', (t) => ({
    accountId: t.uuid('account_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name: t.varchar('name', { length: 100 }).notNull(),
    type: accountTypeEnum('type').notNull(),
    initialBalance: t.numeric('initial_balance', { precision: 15, scale: 2 }).default('0').notNull(),
    currentBalance: t.numeric('current_balance', { precision: 15, scale: 2 }).default('0').notNull(),
    currency: t.varchar('currency', { length: 10 }).default('IDR').notNull(),
    isArchived: t.boolean('is_archived').default(false).notNull(),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    index('accounts_user_idx').on(table.userId),
]);
