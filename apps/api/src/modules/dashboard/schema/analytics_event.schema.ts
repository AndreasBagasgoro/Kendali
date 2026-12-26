import { pgTable } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';



export const analyticsEventTable = pgTable('analytics_event', (t) => ({
    analyticsEventId: t.uuid('analytics_event_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    eventType: t.text('event').notNull(), // mis. transaction.created, habit.logged, goal.contribution_added
    payload: t.jsonb('payload').notNull(), // 	snapshot data event saat terjadi
    occuredAt: t.timestamp('occured_at').defaultNow().notNull()
   
}));
