import { pgTable, pgEnum } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { accountsTable } from '../../finance/schema/account.schema';

export const goalStatusEnum = pgEnum('goal_status', ['active', 'achieved', 'abandoned']);

// Tabel utama goal (savings goal)
export const goalsTable = pgTable('goals', (t) => ({
    goalId:          t.uuid('goal_id').primaryKey().defaultRandom(),
    userId:          t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name:            t.varchar('name', { length: 100 }).notNull(),
    // description:     t.text('description'),
    targetAmount:    t.numeric('target_amount', { precision: 15, scale: 2 }).notNull(),
    currentAmount:   t.numeric('current_amount', { precision: 15, scale: 2 }).default('0').notNull(),
    deadline:        t.date('deadline'),                            // opsional, harus di masa depan jika diisi
    linkedAccountId: t.uuid('linked_account_id').references(() => accountsTable.accountId),                  // akun tempat dana goal disimpan
    status:          goalStatusEnum('status').default('active').notNull(),
    createdAt:       t.timestamp('created_at').defaultNow().notNull(),
    updatedAt:       t.timestamp('updated_at').defaultNow().notNull(),
}));
