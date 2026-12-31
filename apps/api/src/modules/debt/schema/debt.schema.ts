import { sql } from 'drizzle-orm';
import { check, index, pgEnum, pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { contactsTable } from './contact.schema';
import { splitBillsTable } from './split.schema';

/** `receivable`: teman berutang kepada pengguna. `payable`: pengguna berutang kepada teman. */
export const debtDirectionEnum = pgEnum('debt_direction', ['receivable', 'payable']);
export const debtPaymentKindEnum = pgEnum('debt_payment_kind', ['payment', 'forgiven']);

/** Sisa utang tidak disimpan; selalu dihitung dari pembayarannya. */
export const debtsTable = pgTable('debts', (t) => ({
    debtId: t.uuid('debt_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    contactId: t.uuid('contact_id').notNull().references(() => contactsTable.contactId),
    direction: debtDirectionEnum('direction').notNull(),
    amount: t.numeric('amount', { precision: 15, scale: 2 }).notNull(),
    txDate: t.date('tx_date').notNull(),
    dueDate: t.date('due_date'),
    note: t.text('note'),
    splitBillId: t.uuid('split_bill_id').references(() => splitBillsTable.splitBillId),
    clientRequestId: t.uuid('client_request_id'),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    check('debts_amount_positive', sql`${table.amount} > 0`),
    check('debts_due_date_valid', sql`${table.dueDate} >= ${table.txDate}`),
    uniqueIndex('debts_client_request_unique').on(table.userId, table.clientRequestId),
    uniqueIndex('debts_split_contact_unique').on(table.splitBillId, table.contactId),
    index('debts_user_idx').on(table.userId),
    index('debts_contact_idx').on(table.contactId),
]);

export const debtPaymentsTable = pgTable('debt_payments', (t) => ({
    paymentId: t.uuid('payment_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    debtId: t.uuid('debt_id').notNull().references(() => debtsTable.debtId),
    kind: debtPaymentKindEnum('kind').notNull(),
    amount: t.numeric('amount', { precision: 15, scale: 2 }).notNull(),
    txDate: t.date('tx_date').notNull(),
    clientRequestId: t.uuid('client_request_id'),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
}), (table) => [
    check('debt_payments_amount_positive', sql`${table.amount} > 0`),
    uniqueIndex('debt_payments_client_request_unique').on(table.userId, table.clientRequestId),
    index('debt_payments_debt_idx').on(table.debtId),
]);
