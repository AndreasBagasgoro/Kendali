import { sql } from 'drizzle-orm';
import { check, index, pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { accountsTable } from './account.schema';
import { categoriesTable } from './category.schema';
import { recurringTransactionsTable } from './recurring_transactions';

export const transactionTypeEnum = pgEnum('transaction_type', [
    'income',
    'expense',
    'transfer_out',
    'transfer_in',
    'adjustment_in',
    'adjustment_out',
]);

export const transactionsTable = pgTable('transactions', (t) => ({
    transactionId: t.uuid('transaction_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }), // akun yang terdampak baris ini
    accountId: t.uuid('account_id').notNull().references(() => accountsTable.accountId),
    categoryId: t.uuid('category_id').references(() => categoriesTable.categoryId), //null untuk baris transfer_out/transfer_in
    type: transactionTypeEnum('type').notNull(),
    amount: t.numeric('amount', { precision: 15, scale: 2 }).notNull(), // 	selalu nilai positif; arah ditentukan oleh typ
    feeAmount: t.numeric('fee_amount', { precision: 15, scale: 2 }).default('0').notNull(), //		hanya relevan di baris transfer_out; biaya admin transfer, ikut mengurangi saldo akun asal
    note: t.text('note'),
    txDate: t.date('tx_date').notNull(),
    tags: t.jsonb('tags').default([]), // 	array string bebas
    createdFromRecurringId: t.uuid('created_from_recurring_id').references(() => recurringTransactionsTable.recurringTransactionId, { onDelete: 'set null' }), //terisi kalau transaksi hasil auto-generate
    transferPairId: t.uuid('transfer_pair_id'), // 	sama untuk 2 baris transfer_out & transfer_in yang berpasangan
    toAccountId: t.uuid('to_account_id').references(() => accountsTable.accountId), // hanya diisi di baris transfer_out, memudahkan query "transfer ke akun mana
    clientRequestId: t.uuid('client_request_id'), // dibuat ponsel; mencegah transaksi ganda saat permintaan dikirim ulang
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt:t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    check('transactions_amount_positive', sql`${table.amount} > 0`),
    check('transactions_fee_not_negative', sql`${table.feeAmount} >= 0`),
    uniqueIndex('transactions_client_request_unique').on(table.userId, table.clientRequestId),
    index('transactions_history_idx').on(table.userId, table.txDate.desc().nullsFirst(), table.createdAt.desc().nullsFirst(), table.transactionId.desc().nullsFirst()),
    index('transactions_account_idx').on(table.accountId),
    index('transactions_category_idx').on(table.categoryId),
    index('transactions_pair_idx').on(table.transferPairId),
]);
