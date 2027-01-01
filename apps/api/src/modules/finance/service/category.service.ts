import type { CategoryIcon, CreateCategoryInput, UpdateCategoryInput } from '@kendali/shared-schema';
import { db, type DbExecutor } from '../../../core/database/client';
import { isForeignKeyViolation, isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';
import { isUuid } from '../../../core/validation/is-uuid';
import * as repo from '../repository/category.repository';
import { moveTransactions } from '../repository/transaction.repository';

const defaults: Record<repo.Category['type'], [name: string, icon: CategoryIcon][]> = {
  expense: [
    ['Makan & minum', 'food'],
    ['Transportasi', 'transport'],
    ['Belanja', 'shopping'],
    ['Tagihan', 'bill'],
    ['Kesehatan', 'health'],
    ['Hiburan', 'fun'],
    ['Pendidikan', 'education'],
    ['Lainnya', 'other'],
  ],
  income: [
    ['Gaji', 'salary'],
    ['Bonus', 'bonus'],
    ['Hadiah', 'gift'],
    ['Lainnya', 'other'],
  ],
};

const notFound = () => new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan');

function rethrow(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new AppError(409, 'CATEGORY_EXISTS', 'Kategori dengan nama ini sudah ada');
  }
  if (isForeignKeyViolation(error)) {
    throw new AppError(409, 'CATEGORY_IN_USE', 'Kategori ini masih dipakai. Pilih kategori lain untuk transaksinya');
  }
  throw error;
}

/** Memastikan kategori milik pengguna dan tidak terhapus sampai transaksi database selesai. */
export async function lockCategory(userId: string, categoryId: string, tx: DbExecutor): Promise<repo.Category> {
  const [category] = await repo.lockCategories(userId, [categoryId], 'key share', tx);
  if (!category) throw notFound();
  return category;
}

/** Seperti `lockCategory`, dan memastikan jenisnya sesuai. */
export async function lockCategoryForUse(
  userId: string,
  categoryId: string,
  type: repo.Category['type'],
  tx: DbExecutor,
): Promise<void> {
  const category = await lockCategory(userId, categoryId, tx);
  if (category.type !== type) {
    throw new AppError(400, 'CATEGORY_TYPE_MISMATCH', 'Kategori tidak sesuai dengan jenis transaksi');
  }
}

/** Dipanggil di transaksi yang sama dengan pembuatan pengguna. */
export async function createDefaultCategories(userId: string, tx: DbExecutor): Promise<void> {
  const rows = (['expense', 'income'] as const).flatMap((type) =>
    defaults[type].map(([name, icon]) => ({ userId, type, name, icon, isDefault: true })),
  );
  await repo.insertCategories(rows, tx);
}

export const getCategories = (userId: string) => repo.findCategories(userId);

export async function createCategory(userId: string, input: CreateCategoryInput) {
  const [category] = await repo.insertCategories([{ ...input, userId }]).catch(rethrow);
  return category;
}

export async function updateCategory(userId: string, categoryId: string, input: UpdateCategoryInput) {
  const category = isUuid(categoryId)
    ? await repo.updateCategory(userId, categoryId, input).catch(rethrow)
    : null;
  if (!category) throw notFound();
  return category;
}

/** Kategori yang sudah dipakai hanya bisa dihapus bila transaksinya dipindahkan ke `moveTo`. */
export async function deleteCategory(userId: string, id: string, moveTo?: string): Promise<void> {
  const categoryId = id.toLowerCase();
  if (!isUuid(categoryId)) throw notFound();
  if (moveTo === categoryId) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Pilih kategori pengganti yang berbeda');
  }

  await db
    .transaction(async (tx) => {
      const ids = moveTo ? [categoryId, moveTo] : [categoryId];
      const categories = await repo.lockCategories(userId, ids, 'update', tx);
      if (categories.length !== ids.length) throw notFound();

      if (moveTo) {
        if (categories[0].type !== categories[1].type) {
          throw new AppError(400, 'CATEGORY_TYPE_MISMATCH', 'Kategori pengganti harus sejenis');
        }
        await moveTransactions(userId, categoryId, moveTo, tx);
      }
      await repo.deleteCategory(categoryId, tx);
    })
    .catch(rethrow);
}
