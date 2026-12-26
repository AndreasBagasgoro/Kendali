import { pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const habitFrequencyType = pgEnum('frequency_type', [
    'daily',
    'weekly',
    'custom_days'
])

export const habitsTable = pgTable('habits', (t) => ({
    habitId: t.uuid('habit_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name: t.varchar('name', {length: 100}).notNull(),
    description: t.text('description'),
    frequencyType: habitFrequencyType('frequency_type').notNull(),
    targetDays: t.jsonb('target_days').default([]), // array hari, mis. [1,3,5] (Senin/Rabu/Jumat), dipakai kalau frequency_type=custom_days
    reminderTime: t.time('reminder_time'),
    color: t.text('color'), // 	hex color
    isArchived: t.boolean('is_archived').default(false).notNull(),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}));
