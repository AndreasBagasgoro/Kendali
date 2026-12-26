import { pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { categoriesTable } from './category.schema';

export const budgetPeriodEnum = pgEnum('budget_period', ['monthly', 'yearly']);

export const budgetsTable = pgTable('budgets', (t) => ({
    budgetId: t.uuid('budget_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    categoryId: t.uuid('category_id').notNull().references(() => categoriesTable.categoryId),
    period: budgetPeriodEnum('period').default('monthly').notNull(),
    amountLimit: t.numeric('amount_limit', { precision: 15, scale: 2 }).notNull(),
    periodStart: t.date('period_start').notNull(),
    periodEnd: t.date('period_end').notNull(),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}), (table) => [
    uniqueIndex('budgets_category_period_unique').on(table.userId, table.categoryId, table.period, table.periodStart),
]);
