import { pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const notificationTypeEnum = pgEnum('notification_type', [
    'budget_warning',        // pengeluaran mendekati/melebihi limit budget
    'goal_deadline_near',    // deadline goal mendekat
    'goal_achieved',         // goal berhasil tercapai
    'habit_reminder',        // pengingat check-in habit
    'transaction_created',   // konfirmasi transaksi dibuat
    'welcome',               // notifikasi selamat datang setelah register
    'system',                // notifikasi umum dari sistem
]);

export const notificationsTable = pgTable('notifications', (t) => ({
    notificationId:    t.uuid('notification_id').primaryKey().defaultRandom(),
    userId:            t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    type:              notificationTypeEnum('type').notNull(),
    title:             t.varchar('title', { length: 150 }).notNull(),
    message:           t.text('message').notNull(),
    isRead:            t.boolean('is_read').default(false).notNull(),

    // Polymorphic reference — entity yang memicu notifikasi ini
    relatedEntityType: t.varchar('related_entity_type', { length: 50 }), // e.g. 'budget', 'goal', 'habit', 'transaction'
    relatedEntityId:   t.uuid('related_entity_id'),                       // uuid entity terkait

    createdAt:         t.timestamp('created_at').defaultNow().notNull(),
}));
