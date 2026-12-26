import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { habitsTable } from '../../habit/schema/habits.schema';

export const analyticsHabitTrendsTable = pgTable('analytics_habit_trends', (t) => ({
    analyticsHabitTrendId: t.uuid('analytics_habit_trend_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }), 
    habitId: t.uuid('habit_id').notNull().references(() => habitsTable.habitId, { onDelete: 'cascade' }),
    periodMonth: t.text('period_month').notNull(), // format YYYY-MM
    doneCount: t.integer('done_count').default(0).notNull(),
    skippedCount: t.integer('skipped_count').default(0).notNull(),
    missedCount: t.integer('missed_count').default(0).notNull(),
    consistencyRate: t.numeric('consistency_rate'), // done_count / target_days_count_in_month
    longestStreakInPeriod: t.integer('longest_streak_in_period').default(0).notNull() // streak terpanjang yang terjadi dalam bulan tsb
}), (table) => [
    uniqueIndex('analytics_habit_trends_unique').on(table.userId, table.habitId, table.periodMonth),
])

// Unique index pada (user_id, habit_id, period_month).
