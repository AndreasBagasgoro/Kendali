import { pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { accountsTable } from './account.schema';
import { categoriesTable } from './category.schema';

export const recurringFrequencyEnum = pgEnum('recurring_frequency', [
    'daily',
    'weekly',
    'monthly',
    'yearly',
]);

export const recurringTypeEnum = pgEnum('recurring_type', [
    'income',
    'expense',
    'transfer',
]);

export const recurringTransactionsTable = pgTable('recurring_transactions', (t) => ({
    recurringTransactionId: t.uuid("recurring_transaction_id").primaryKey().defaultRandom(),
    userId: t.uuid("user_id").notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    accountId: t.uuid("account_id").notNull().references(() => accountsTable.accountId),
    toAccountId: t.uuid("to_account_id").references(() => accountsTable.accountId),
    categoryId: t.uuid("category_id").references(() => categoriesTable.categoryId),
    amount: t.numeric("amount", { precision: 15, scale: 2 }).notNull(),
    type: recurringTypeEnum("type").notNull(),
    frequency: recurringFrequencyEnum("frequency").notNull(),
    nextRunAt: t.timestamp("next_run_at").notNull(),
    lastRunAt: t.timestamp("last_run_at"),
    isActive: t.boolean("is_active").default(true).notNull(),
    createdAt: t.timestamp("created_at").defaultNow().notNull(),
    updatedAt: t.timestamp("updated_at").defaultNow().notNull(),
}));
