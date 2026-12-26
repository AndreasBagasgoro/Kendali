import { pgTable, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { usersTable } from '../../users/schema/users.schema';

export const RefreshTokensTable = pgTable("refresh_tokens", (t) => ({
    refreshTokenId: t.uuid("refresh_token_id").primaryKey().defaultRandom(),
    userId: t.uuid("user_id").notNull().references(() => usersTable.userId, { onDelete: 'cascade' }), //token terikat ke user, bukan ke auth_identity tertentu — setelah login (lewat cara apa pun), sesinya setara
    tokenHash: t.text("token_hash").notNull().unique(), //	refresh token tidak disimpan plaintext, di-hash dulu (mis. SHA-256) sebelum disimpan
    issuedAt: t.timestamp("issued_at").defaultNow(),
    expiresAt: t.timestamp("expires_at").notNull(), // 	mis. 7 hari dari issued_at
    revokedAt: t.timestamp("revoked_at"), //diisi saat logout / token di-rotate
    replacedByTokenId: t.uuid("replaced_by_token_id").unique().references((): AnyPgColumn => RefreshTokensTable.refreshTokenId, { onDelete: 'set null' }),
    userAgent: t.text("user_agent"),
    ipAddress: t.text("ip_address")
}));
