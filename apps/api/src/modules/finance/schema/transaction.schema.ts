import { sql } from 'drizzle-orm';
import { check, index, pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { debtPaymentsTable, debtsTable } from '../../debt/schema/debt.schema';
import { splitBillsTable } from '../../debt/schema/split.schema';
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
    'debt_in',
    'debt_out',
]);

export const transactionsTable = pgTable('transactions', (t) => ({
    transactionId: t.uuid('transaction_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }), // akun yang terdampak baris ini
    accountId: t.uuid('account_id').references(() => accountsTable.accountId), // kosong bila tidak ada saldo yang berubah, misalnya dibayarkan teman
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
    // Asal transaksi; tanpa cascade, supaya baris tidak hilang tanpa saldonya dikembalikan.
    debtId: t.uuid('debt_id').references(() => debtsTable.debtId),
    debtPaymentId: t.uuid('debt_payment_id').references(() => debtPaymentsTable.paymentId), // hanya untuk pelunasan dan pengikhlasan
    splitBillId: t.uuid('split_bill_id').references(() => splitBillsTable.splitBillId),
    clientRequestId: t.uuid('client_request_id'), // dibuat ponsel; mencegah transaksi ganda saat permintaan dikirim ulang
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt:t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    check('transactions_amount_positive', sql`${table.amount} > 0`),
    check('transactions_fee_not_negative', sql`${table.feeAmount} >= 0`),
    check('transactions_account_required', sql`${table.accountId} IS NOT NULL OR ${table.type} IN ('income', 'expense')`),
    uniqueIndex('transactions_client_request_unique').on(table.userId, table.clientRequestId),
    index('transactions_history_idx').on(table.userId, table.txDate.desc().nullsFirst(), table.createdAt.desc().nullsFirst(), table.transactionId.desc().nullsFirst()),
    index('transactions_account_idx').on(table.accountId),
    index('transactions_category_idx').on(table.categoryId),
    index('transactions_pair_idx').on(table.transferPairId),
    index('transactions_debt_idx').on(table.debtId),
    index('transactions_debt_payment_idx').on(table.debtPaymentId),
    index('transactions_split_idx').on(table.splitBillId),
]);
