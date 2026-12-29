import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { db, type DbExecutor } from '../../../core/database/client';
import { categoriesTable } from '../schema/category.schema';

export type Category = typeof categoriesTable.$inferSelect;
export type NewCategory = typeof categoriesTable.$inferInsert;

export async function findCategories(userId: string): Promise<Category[]> {
  return db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.userId, userId))
    .orderBy(asc(categoriesTable.type), sql`lower(${categoriesTable.name})`);
}

export async function insertCategories(rows: NewCategory[], executor: DbExecutor = db): Promise<Category[]> {
  return executor.insert(categoriesTable).values(rows).returning();
}

export async function updateCategory(
  userId: string,
  categoryId: string,
  data: Partial<Pick<Category, 'name' | 'icon' | 'color'>>,
): Promise<Category | null> {
  const [category] = await db
    .update(categoriesTable)
    .set(data)
    .where(and(eq(categoriesTable.userId, userId), eq(categoriesTable.categoryId, categoryId)))
    .returning();
  return category ?? null;
}

/**
 * Mengunci kategori sampai transaksi database selesai, berurutan menurut ID.
 * `key share`: akan dipakai transaksi keuangan. `update`: akan dihapus.
 */
export async function lockCategories(
  userId: string,
  categoryIds: string[],
  mode: 'key share' | 'update',
  tx: DbExecutor,
): Promise<Category[]> {
  return tx
    .select()
    .from(categoriesTable)
    .where(and(eq(categoriesTable.userId, userId), inArray(categoriesTable.categoryId, categoryIds)))
    .orderBy(asc(categoriesTable.categoryId))
    .for(mode);
}

export async function deleteCategory(categoryId: string, tx: DbExecutor): Promise<void> {
  await tx.delete(categoriesTable).where(eq(categoriesTable.categoryId, categoryId));
}
