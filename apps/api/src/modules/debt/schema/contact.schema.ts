import { sql } from 'drizzle-orm';
import { pgTable, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

/** Teman yang berurusan uang dengan pengguna; tidak perlu punya akun Kendali. */
export const contactsTable = pgTable('contacts', (t) => ({
    contactId: t.uuid('contact_id').primaryKey().defaultRandom(),
    userId: t.uuid('user_id').notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    name: t.varchar('name', { length: 100 }).notNull(),
    createdAt: t.timestamp('created_at').defaultNow().notNull(),
    updatedAt: t.timestamp('updated_at').defaultNow().$onUpdate(() => sql`now()`).notNull(),
}), (table) => [
    uniqueIndex('contacts_name_unique').on(table.userId, sql`lower(${table.name})`),
]);
