import { sql } from 'drizzle-orm';
import { check, index, pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';
import { contactsTable } from './contact.schema';

export const splitBillsTable = pgTable('split_bills', (t) => ({
    splitBillId: t.uuid('split_bill_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    title: t.varchar('title', { length: 100 }).notNull(),
    total: t.numeric('total', { precision: 15, scale: 2 }).notNull(),
    txDate: t.date('tx_date').notNull(),
    payerContactId: t.uuid('payer_contact_id').references(() => contactsTable.contactId), // kosong berarti pengguna sendiri
    clientRequestId: t.uuid('client_request_id'),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    check('split_bills_total_positive', sql`${table.total} > 0`),
    uniqueIndex('split_bills_client_request_unique').on(table.userId, table.clientRequestId),
    index('split_bills_payer_idx').on(table.payerContactId),
]);

export const splitParticipantsTable = pgTable('split_participants', (t) => ({
    participantId: t.uuid('participant_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    splitBillId: t.uuid('split_bill_id').notNull().references(() => splitBillsTable.splitBillId, { onDelete: 'cascade' }),
    contactId: t.uuid('contact_id').references(() => contactsTable.contactId), // kosong berarti pengguna sendiri
    amount: t.numeric('amount', { precision: 15, scale: 2 }).notNull(),
}), (table) => [
    check('split_participants_amount_not_negative', sql`${table.amount} >= 0`),
    uniqueIndex('split_participants_contact_unique').on(table.splitBillId, table.contactId),
    uniqueIndex('split_participants_me_unique').on(table.splitBillId).where(sql`${table.contactId} IS NULL`),
    index('split_participants_user_idx').on(table.userId),
    index('split_participants_contact_idx').on(table.contactId),
]);

