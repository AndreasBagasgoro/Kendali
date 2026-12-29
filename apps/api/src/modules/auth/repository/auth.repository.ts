import { db, type DbExecutor } from '../../../core/database/client';
import { AuthTable } from '../schema/auth.schema';
import { usersTable } from '../../users/schema/users.schema';
import { RefreshTokensTable } from '../schema/refresh_tokens.schema';
import { eq, and, isNull } from 'drizzle-orm';


export type AuthProvider = (typeof AuthTable.$inferSelect)['provider'];

// ── Auth Identity ──

export async function findAuthByUserId(userId: string, provider: 'password' | 'google', executor: DbExecutor = db) {
  const [auth] = await executor.select().from(AuthTable)
    .where(and(eq(AuthTable.userId, userId), eq(AuthTable.provider, provider)))
    .limit(1);
  return auth ?? null;
}

export async function findAuthByProviderId(provider: 'google', providerUserId: string, executor: DbExecutor = db) {
  const [auth] = await executor.select().from(AuthTable)
    .where(and(eq(AuthTable.provider, provider), eq(AuthTable.providerUserId, providerUserId)))
    .limit(1);
  return auth ?? null;
}

export async function findAllProvidersByUserId(userId: string, executor: DbExecutor = db) {
  const auths = await executor.select({ provider: AuthTable.provider }).from(AuthTable)
    .where(eq(AuthTable.userId, userId));
  return auths.map(a => a.provider);
}

export async function createAuthIdentity(data: {
  userId: string;
  provider: 'password' | 'google';
  providerUserId?: string;
  passwordHash?: string;
  emailAtProvider?: string;
  isEmailVerifiedByProvider?: boolean;
}, executor: DbExecutor = db) {
  const [auth] = await executor.insert(AuthTable).values(data).returning();
  return auth;
}

export async function deleteAuthIdentity(userId: string, provider: AuthProvider, executor: DbExecutor = db) {
  await executor.delete(AuthTable)
    .where(and(eq(AuthTable.userId, userId), eq(AuthTable.provider, provider)));
}

export async function updatePasswordHash(authId: string, passwordHash: string, executor: DbExecutor = db) {
  await executor.update(AuthTable)
    .set({ passwordHash })
    .where(eq(AuthTable.authId, authId));
}

// ── Refresh Tokens ──

export async function createRefreshToken(data: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent?: string;
  ipAddress?: string;
}, executor: DbExecutor = db) {
  const [token] = await executor.insert(RefreshTokensTable).values(data).returning();
  return token;
}

/** Mencari token apa pun statusnya, termasuk yang sudah dicabut. */
export async function findRefreshTokenByHash(tokenHash: string, executor: DbExecutor = db) {
  const [token] = await executor.select().from(RefreshTokensTable)
    .where(eq(RefreshTokensTable.tokenHash, tokenHash))
    .limit(1);
  return token ?? null;
}

export async function findRefreshTokenById(refreshTokenId: string, executor: DbExecutor = db) {
  const [token] = await executor.select().from(RefreshTokensTable)
    .where(eq(RefreshTokensTable.refreshTokenId, refreshTokenId))
    .limit(1);
  return token ?? null;
}

/**
 * Mengunci pengguna selama transaksi berjalan, supaya perubahan sesinya
 * terjadi bergantian. Tanpa ini, sesi baru bisa lolos dari pencabutan massal.
 */
export async function lockUserSessions(userId: string, tx: DbExecutor) {
  await tx.select({ userId: usersTable.userId }).from(usersTable)
    .where(eq(usersTable.userId, userId))
    .for('update');
}

export async function revokeRefreshToken(refreshTokenId: string, replacedByTokenId: string | null, executor: DbExecutor = db) {
  await executor.update(RefreshTokensTable)
    .set({ revokedAt: new Date(), replacedByTokenId })
    .where(eq(RefreshTokensTable.refreshTokenId, refreshTokenId));
}

export async function revokeAllUserTokens(userId: string, executor: DbExecutor = db) {
  await executor.update(RefreshTokensTable)
    .set({ revokedAt: new Date() })
    .where(and(
      eq(RefreshTokensTable.userId, userId),
      isNull(RefreshTokensTable.revokedAt),
    ));
}
