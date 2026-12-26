import { pgTable, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const providerEnum = pgEnum("provider", [
    'password',
    'google',
    'apple',
]);

export const AuthTable = pgTable("auth", (t) => ({
    authId: t.uuid("auth_id").primaryKey().defaultRandom(),
    userId: t.uuid("user_id").notNull().references(() => usersTable.userId, { onDelete: 'cascade' }),
    provider: providerEnum("provider").notNull(),
    providerUserId: t.varchar("provider_user_id", { length: 255 }),
    passwordHash: t.varchar("password_hash", { length: 255 }),
    emailAtProvider: t.varchar("email_at_provider", { length: 255 }),
    isEmailVerifiedByProvider: t.boolean("is_email_verified_by_provider").default(false),
    createdAt: t.timestamp("created_at").defaultNow()
}), (table) => [
    uniqueIndex('auth_user_provider_unique').on(table.userId, table.provider),
    uniqueIndex('auth_provider_user_unique').on(table.provider, table.providerUserId),
]);
