import { pgTable } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { transactionsTable } from '../../finance/schema/transaction.schema';
import { goalsTable } from './goal.schema';

export const goalContributionsTable = pgTable('goal_contributions', (t) => ({
    contributionId:       t.uuid('contribution_id').primaryKey().defaultRandom(),
    userId:               t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    goalId:               t.uuid('goal_id').notNull().references(() => goalsTable.goalId, { onDelete: 'cascade' }),
    amount:               t.numeric('amount', { precision: 15, scale: 2 }).notNull(),
    contributedAt:        t.timestamp('contributed_at').defaultNow().notNull(),
    note:                 t.text('note'),
    relatedTransactionId: t.uuid('related_transaction_id').references(() => transactionsTable.transactionId, { onDelete: 'set null' }),        // link ke transaksi finance (nullable)
    createdAt:            t.timestamp('created_at').defaultNow().notNull(),
}));
