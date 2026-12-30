import { sql } from 'drizzle-orm';
import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

/** Jadwalnya ada di `habit_schedules`, karena bisa berubah dari waktu ke waktu. */
export const habitsTable = pgTable('habits', (t) => ({
    habitId: t.uuid('habit_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name: t.varchar('name', {length: 100}).notNull(),
    icon: t.varchar('icon', { length: 50 }).notNull(),
    description: t.text('description'),
    reminderTime: t.time('reminder_time'),
    color: t.text('color'), // 	hex color
    isArchived: t.boolean('is_archived').default(false).notNull(),
    clientRequestId: t.uuid('client_request_id'), // dibuat ponsel; mencegah habit ganda saat permintaan dikirim ulang
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    // Sekaligus dipakai untuk mencari semua habit milik satu pengguna.
    uniqueIndex('habits_client_request_unique').on(table.userId, table.clientRequestId),
]);
