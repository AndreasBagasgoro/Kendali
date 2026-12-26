import { db, type DbExecutor } from '../../../core/database/client';
import { usersTable } from '../schema/users.schema';
import { eq } from 'drizzle-orm';

export async function findUserByEmail(email: string, executor: DbExecutor = db) {
  const [user] = await executor.select().from(usersTable).where(eq(usersTable.email, email)).limit(1);
  return user ?? null;
}

export async function findUserById(userId: string) {
  const [user] = await db.select().from(usersTable).where(eq(usersTable.userId, userId)).limit(1);
  return user ?? null;
}

export async function createUser(data: { email: string; name: string; avatarUrl?: string }, executor: DbExecutor = db) {
  const [user] = await executor.insert(usersTable).values({
    email: data.email,
    name: data.name,
    avatarUrl: data.avatarUrl ?? '',
    timezone: 'Asia/Jakarta', // Default
    currency: 'IDR',        // Default
  }).returning();
  return user;
}

export async function updateUserProfile(userId: string, data: { name?: string, avatarUrl?: string , currency?: string, timezone?: string}) {
    const [user] =await db.update(usersTable).set(data).where(eq(usersTable.userId, userId)).returning();
    return user;
}
