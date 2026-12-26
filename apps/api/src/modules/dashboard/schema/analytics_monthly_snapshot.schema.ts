import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const analyticMonthlySnapshotsTable = pgTable('analytic_monthly_snapshots', (t) => ({
    monthlySnapshotId: t.uuid('monthly_snapshot_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    periodMonth: t.text('period_month').notNull(), // 	format YYYY-MM, mis. 2026-07
    totalIncome: t.numeric('total_income').default('0').notNull(), 
    totalExpense: t.numeric('total_expense').default('0').notNull(),
    netSavings: t.numeric('net_savings').default('0').notNull(), // total_income - total_expense
    savingsRate: t.numeric('savings_rate'), // net_savings / total_income, dalam persen
    topExpenseCategoryId: t.uuid('top_expense_category'), // kategori dengan expense terbesar bulan itu
    budgetAdherenceRate: t.numeric('budget_adherence_rate'), // persentase budget yang tidak melebihi limit bulan itu
    avgHabitConsistencyRate: t.numeric('avg_habit_consistency_rate'), // rata-rata consistency rate semua habit aktif bulan itu
    goalsTotalContributed: t.numeric('goals_total_contributed').default('0'), // 	total kontribusi ke semua goal bulan itu
    computedAt: t.timestamp('computed_at').defaultNow().notNull(),
    

}), (table) => [
    uniqueIndex('analytic_monthly_snapshots_unique').on(table.userId, table.periodMonth),
]);
