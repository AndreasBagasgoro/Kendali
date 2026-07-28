import { pgTable, pgEnum } from 'drizzle-orm/pg-core';

export const transactionTypeEnum = pgEnum('transaction_type', [
    'income',
    'expense',
    'transfer_out',
    'transfer_in',
]);

export const transactionsTable = pgTable('transactions', (t) => ({
    transactionId: t.uuid('transaction_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull(), // akun yang terdampak baris ini
    accountId: t.uuid('account_id').notNull(),
    categoryId: t.uuid('category_id'), //null untuk baris transfer_out/transfer_in
    type: transactionTypeEnum('type').notNull(),
    amount: t.numeric('amount', { precision: 15, scale: 2 }).notNull(), // 	selalu nilai positif; arah ditentukan oleh typ
    feeAmount: t.numeric('fee_amount', { precision: 15, scale: 2 }).default('0').notNull(), //		hanya relevan di baris transfer_out; biaya admin transfer, ikut mengurangi saldo akun asal
    note: t.text('note'),
    txDate: t.date('tx_date').notNull(),
    tags: t.jsonb('tags').default([]), // 	array string bebas
    createdFromRecurringId: t.uuid('created_from_recurring_id'), //terisi kalau transaksi hasil auto-generate
    transferPairId: t.uuid('transfer_pair_id'), // 	sama untuk 2 baris transfer_out & transfer_in yang berpasangan
    toAccountId: t.uuid('to_account_id'), // hanya diisi di baris transfer_out, memudahkan query "transfer ke akun mana
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt:t.timestamp('updated_at').defaultNow().notNull(),
}));
