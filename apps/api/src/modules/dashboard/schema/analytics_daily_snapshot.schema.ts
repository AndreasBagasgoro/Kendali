import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const analyticsDailySnapshotsTable = pgTable('analytics_daily_snapshots', (t) => ({
    id: t.uuid('id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    snapshotDate: t.date('snapshot_date').notNull(),
    totalIncome: t.numeric('total_income').default('0').notNull(),//	total income (exclude transfer) hari itu
    totalExpense: t.numeric('total_expense').default('0').notNull(), // 	total expense (exclude transfer) hari itu
    netWorth: t.numeric('net_worth').default('0').notNull(), // 	SUM(current_balance) semua akun aktif, per akhir hari itu
    habitsDoneCount: t.integer('habits_done_count').default(0).notNull(), // jumlah habit yang di-log done hari itu
    habitTargetCount: t.integer('habit_target_count').default(0).notNull(), //	jumlah habit yang seharusnya di-check-in hari itu (sesuai target_days)
    computedAt: t.timestamp('computed_at').defaultNow().notNull(), // 	kapan baris ini terakhir di-upsert
}), (table) => [
    uniqueIndex('analytics_daily_snapshots_unique').on(table.userId, table.snapshotDate),
])

// Unique index pada (user_id, snapshot_date) — 1 baris per user per hari, di-upsert (bukan insert baru) tiap kali ada event relevan di hari yang sama.
