import { db } from '../../../core/database/client';
import { usersTable } from '../../../modules/users/schema/users.schema';
import { AuthTable } from '../schema/auth.schema';
import { RefreshTokensTable } from '../schema/refresh_tokens.schema';
import { eq, and, isNull } from 'drizzle-orm';

// ── Users ──

export async function findUserByEmail(email: string) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  return user ?? null;
}

export async function findUserById(userId: string) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.userId, userId)).limit(1);
  return user ?? null;
}

export async function createUser(data: { email: string; name: string }) {
  const [user] = await db.insert(usersTable).values({
    email: data.email,
    name: data.name,
    avatarUrl: '',
  }).returning();
  return user;
}

// ── Auth Identity ──

export async function findAuthByUserId(userId: string, provider: 'password' | 'google') {
  const [auth] = await db.select().from(AuthTable)
    .where(and(eq(AuthTable.userId, userId), eq(AuthTable.provider, provider)))
    .limit(1);
  return auth ?? null;
}

export async function createAuthIdentity(data: {
  userId: string;
  provider: 'password' | 'google';
  passwordHash?: string;
  emailAtProvider?: string;
}) {
  const [auth] = await db.insert(AuthTable).values(data).returning();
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
}) {
  const [token] = await db.insert(RefreshTokensTable).values(data).returning();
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
