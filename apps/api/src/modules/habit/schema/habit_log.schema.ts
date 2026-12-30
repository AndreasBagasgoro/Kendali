import { sql } from 'drizzle-orm';
import { index, pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { habitsTable } from './habits.schema';

// `missed` tidak pernah disimpan: hari yang terlewat dihitung dari jadwal.
export const habitLogStatusEnum = pgEnum("habit_log_status", ["done", "skipped", "missed"]);

export const habitLogsTable = pgTable("habit_logs", (t) => ({
    habitLogsId: t.uuid('habit_log_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    habitId: t.uuid('habit_id').notNull().references(() => habitsTable.habitId, { onDelete: 'cascade' }),
    logDate: t.date('log_date').notNull(),
    status: habitLogStatusEnum('status').notNull(),
    note: t.text('text'),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    uniqueIndex('habit_logs_habit_date_unique').on(table.habitId, table.logDate),
    index('habit_logs_user_date_idx').on(table.userId, table.logDate),
]);
