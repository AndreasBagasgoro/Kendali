import { pgTable, pgEnum } from 'drizzle-orm/pg-core';

export const providerEnum = pgEnum("provider", [
    'password',
    'google'
]);

export const AuthTable = pgTable("auth", (t) => ({
    authId: t.uuid("auth_id").primaryKey().defaultRandom(),
    userId: t.uuid("user_id").notNull(),
    provider: providerEnum("provider").notNull(),
    providerUserId: t.varchar("provider_user_id", { length: 50 }),
    passwordHash: t.varchar("password_hash", { length: 255 }),
    emailAtProvider: t.varchar("email_at_provider", { length: 50 }),
    isEmailVerifiedByProvider: t.boolean("is_email_verified_by_provider").default(false),
    createdAt: t.timestamp("created_at").defaultNow()
}))