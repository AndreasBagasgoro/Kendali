import { sql } from 'drizzle-orm';
import { pgTable } from 'drizzle-orm/pg-core';

export const usersTable = pgTable("users", (t) => ({
    userId: t.uuid("user_id").primaryKey().defaultRandom(),
    email: t.varchar("email", {length: 255}).notNull().unique(),
    name: t.varchar("name", {length: 120}).notNull(),
    avatarUrl: t.text("avatar_url").notNull(),
    currency: t.varchar("currency", {length: 10}).default("IDR").notNull(),
    timezone: t.varchar("timezone", {length: 50}).default("Asia/Jakarta").notNull(),
    createdAt: t.timestamp("created_at").defaultNow().notNull(),
    updatedAt: t.timestamp("updated_at").defaultNow().$onUpdate(() => sql`now()`).notNull(),
}))