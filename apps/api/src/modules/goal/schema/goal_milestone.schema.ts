import { pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { goalsTable } from './goal.schema';

export const goalMilestonesEnum = pgEnum('status', ['pending', 'completed']);
// Milestone adalah checkpoint/target antara dalam sebuah goal
// Contoh: Goal "Beli Laptop 15jt" → milestone "Kumpulkan 5jt", "Kumpulkan 10jt"
export const goalMilestonesTable = pgTable('goal_milestones', (t) => ({
    milestoneId: t.uuid('milestone_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    goalId: t.uuid('goal_id').notNull().references(() => goalsTable.goalId, { onDelete: 'cascade' }),
    name: t.varchar('name', { length: 100 }).notNull(), // 	mis. "Tahap 1 — DP Motor"
    targetAmount: t.numeric('target_amount', { precision: 15, scale: 2 }).notNull(),  // 	harus ≤ goals.target_amount (divalidasi di service, bukan constraint DB)
    targetDate: t.date('target_date'),
    status: goalMilestonesEnum('status').default('pending').notNull(),
    achievedAt: t.timestamp('achieved_at'),                                          // diisi saat milestone tercapai
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().notNull(),
}));
