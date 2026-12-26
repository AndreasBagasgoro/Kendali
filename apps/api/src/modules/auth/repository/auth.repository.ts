import { db, type DbExecutor } from '../../../core/database/client';
import { AuthTable } from '../schema/auth.schema';
import { RefreshTokensTable } from '../schema/refresh_tokens.schema';
import { eq, and, isNull } from 'drizzle-orm';


// ── Auth Identity ──

export async function findAuthByUserId(userId: string, provider: 'password' | 'google') {
  const [auth] = await db.select().from(AuthTable)
    .where(and(eq(AuthTable.userId, userId), eq(AuthTable.provider, provider)))
    .limit(1);
  return auth ?? null;
}

export async function findAuthByProviderId(provider: 'google', providerUserId: string) {
  const [auth] = await db.select().from(AuthTable)
    .where(and(eq(AuthTable.provider, provider), eq(AuthTable.providerUserId, providerUserId)))
    .limit(1);
  return auth ?? null;
}

export async function findAllProvidersByUserId(userId: string) {
  const auths = await db.select({ provider: AuthTable.provider }).from(AuthTable)
    .where(eq(AuthTable.userId, userId));
  return auths.map(a => a.provider);
}

export async function createAuthIdentity(data: {
  userId: string;
  provider: 'password' | 'google';
  providerUserId?: string;
  passwordHash?: string;
  emailAtProvider?: string;
}, executor: DbExecutor = db) {
  const [auth] = await executor.insert(AuthTable).values(data).returning();
  return auth;
}

export async function updatePasswordHash(authId: string, passwordHash: string) {
  await db.update(AuthTable)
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

export async function findRefreshTokenByHash(tokenHash: string) {
  const [token] = await db.select().from(RefreshTokensTable)
    .where(and(
      eq(RefreshTokensTable.tokenHash, tokenHash),
      isNull(RefreshTokensTable.revokedAt),
    ))
    .limit(1);
  return token ?? null;
}

export async function revokeRefreshToken(refreshTokenId: string, replacedByTokenId?: string) {
  await db.update(RefreshTokensTable)
    .set({
      revokedAt: new Date(),
      replacedByTokenId: replacedByTokenId ?? null,
    })
    .where(eq(RefreshTokensTable.refreshTokenId, refreshTokenId));
}

export async function revokeAllUserTokens(userId: string) {
  await db.update(RefreshTokensTable)
    .set({ revokedAt: new Date() })
    .where(and(
      eq(RefreshTokensTable.userId, userId),
      isNull(RefreshTokensTable.revokedAt),
    ));
}
