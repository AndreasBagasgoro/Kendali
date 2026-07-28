import { pgTable, pgEnum } from 'drizzle-orm/pg-core';

export const budgetPeriodEnum = pgEnum('budget_period', ['monthly', 'yearly']);

export const budgetsTable = pgTable('budgets', (t) => ({
    budgetId: t.uuid('budget_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull(),
    categoryId: t.uuid('category_id').notNull(),
    period: budgetPeriodEnum('period').default('monthly').notNull(),
    amountLimit: t.numeric('amount_limit', { precision: 15, scale: 2 }).notNull(),
    periodStart: t.date('period_start').notNull(),
    periodEnd: t.date('period_end').notNull(),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}));
