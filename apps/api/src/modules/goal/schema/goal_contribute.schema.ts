import { pgTable } from "drizzle-orm/pg-core";

export const goalContributionsTable = pgTable('goal_contributions', (t) => ({
    contributionId:       t.uuid('contribution_id').primaryKey().defaultRandom(),
    userId:               t.uuid('user_id').notNull(),
    goalId:               t.uuid('goal_id').notNull(),
    amount:               t.numeric('amount', { precision: 15, scale: 2 }).notNull(),
    contributedAt:        t.timestamp('contributed_at').defaultNow().notNull(),
    note:                 t.text('note'),
    relatedTransactionId: t.uuid('related_transaction_id'),        // link ke transaksi finance (nullable)
    createdAt:            t.timestamp('created_at').defaultNow().notNull(),
}));