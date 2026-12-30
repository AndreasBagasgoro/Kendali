import { sql } from 'drizzle-orm';
import { check, index, pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { habitsTable } from './habits.schema';

/**
 * Jadwal habit beserta masa berlakunya. Hari yang sudah lewat tetap dinilai dengan jadwal
 * yang berlaku saat itu, walau jadwalnya kemudian diubah atau habitnya sempat diarsipkan.
 */
export const habitSchedulesTable = pgTable('habit_schedules', (t) => ({
    scheduleId: t.uuid('schedule_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    habitId: t.uuid('habit_id').notNull().references(() => habitsTable.habitId, { onDelete: 'cascade' }),
    startsOn: t.date('starts_on').notNull(),
    endsOn: t.date('ends_on'), // hari terakhir berlaku; kosong berarti masih berlaku
    days: t.smallint('days').array(), // 1 (Senin) sampai 7 (Minggu)
    timesPerWeek: t.smallint('times_per_week'), // harinya bebas
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
}), (table) => [
    check('habit_schedules_one_kind', sql`num_nonnulls(${table.days}, ${table.timesPerWeek}) = 1`),
    check('habit_schedules_days_valid', sql`cardinality(${table.days}) > 0 AND ${table.days} <@ '{1,2,3,4,5,6,7}'::smallint[]`),
    check('habit_schedules_times_valid', sql`${table.timesPerWeek} BETWEEN 1 AND 6`),
    check('habit_schedules_period_valid', sql`${table.endsOn} >= ${table.startsOn}`),
    uniqueIndex('habit_schedules_current_unique').on(table.habitId).where(sql`${table.endsOn} IS NULL`),
    index('habit_schedules_user_idx').on(table.userId),
    index('habit_schedules_habit_idx').on(table.habitId),
]);
