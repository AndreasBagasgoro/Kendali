import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { categoriesTable } from '../../finance/schema/category.schema';

export const analyticsCategoryTrendsTable = pgTable('analytics_category_trends', (t) => ({
    analyticsCategoryTrendsId: t.uuid('analytics_category_trends_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    categoryId: t.uuid('category_id').notNull().references(() => categoriesTable.categoryId, { onDelete: 'cascade' }),
    periodMonth: t.text('period_month').notNull(), // 	format YYYY-MM
    totalAmount: t.numeric('total_amount').default('0').notNull(),
    transactionCount: t.integer('transaction_count').default(0).notNull(),
    avgAmount: t.numeric('avg_amount'), // total_amount / transaction_count
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}), (table) => [
    uniqueIndex('analytics_category_trends_unique').on(table.userId, table.categoryId, table.periodMonth),
]);
