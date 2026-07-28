import { pgTable, pgEnum } from 'drizzle-orm/pg-core';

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
    recurringTransactionId: t.uuid("recurring_transaction_id").notNull().defaultRandom(),
    userId: t.uuid("user_id").notNull(),
    accountId: t.uuid("account_id").notNull(),
    toAccountId: t.uuid("to_account_id"),
    categoryId: t.uuid("category_id"),
    amount: t.numeric("amount").notNull(),
    type: recurringTypeEnum("type").notNull(),
    frequency: recurringFrequencyEnum("frequency").notNull(),
    nextRunAt: t.timestamp("next_run_at"),
    lastRunAt: t.timestamp("last_run_at"),
    isActive: t.boolean("is_active"),
    createdAt: t.timestamp("created_at").defaultNow(),
    updatedAt: t.timestamp("updated_at").defaultNow()
    
    
}));