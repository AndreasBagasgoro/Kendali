import { pgTable } from 'drizzle-orm/pg-core';

export const analyticsCategoryTrendsTable = pgTable('analytics_category_trends', (t) => ({
    analyticsCategoryTrendsId: t.uuid('analytics_category_trends_id').defaultRandom().notNull(),
    userId: t.uuid('user_id').notNull(),
    categoryId: t.uuid('category_id').notNull(),
    periodMonth: t.text('period_month').notNull(), // 	format YYYY-MM
    totalAmount: t.numeric('total_amount').default('0').notNull(),
    transactionCount: t.integer('transaction_count').default(0).notNull(),
    avgAmount: t.numeric('avg_amount'), // total_amount / transaction_count
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}));
