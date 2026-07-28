import { pgTable, pgEnum } from "drizzle-orm/pg-core"

export const habitLogStatusEnum = pgEnum("habit_log_status", ["done", "skipped", "missed"]);

export const habitLogsTable = pgTable("habit_logs", (t) => ({
    habitLogsId: t.uuid('habit_log_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull(),
    habitId: t.uuid('habit_id').notNull(),
    logDate: t.date('log_date').notNull(),
    status: habitLogStatusEnum('status').notNull(),
    note: t.text('text'),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull()
}));