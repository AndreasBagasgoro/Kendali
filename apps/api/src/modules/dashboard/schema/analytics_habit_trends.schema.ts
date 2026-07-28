import { pgTable } from 'drizzle-orm/pg-core';

export const analyticsHabitTrendsTable = pgTable('analytocs_habit_trends', (t) => ({
    analyticsHabitTrendId: t.uuid('analytics_habit_trend_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull(), 
    habitId: t.uuid('habit_id').notNull(),
    periodMonth: t.text('period_month').notNull(), // format YYYY-MM
    doneCount: t.integer('done_count').default(0).notNull(),
    skippedCount: t.integer('skipped_count').default(0).notNull(),
    missedCount: t.integer('missed_count').default(0).notNull(),
    consistencyRate: t.numeric('consistency_rate'), // done_count / target_days_count_in_month
    longesStreakInPeriod: t.integer('longest_streak_in_period').default(0).notNull() // streak terpanjang yang terjadi dalam bulan tsb
}))

// Unique index pada (user_id, habit_id, period_month).
