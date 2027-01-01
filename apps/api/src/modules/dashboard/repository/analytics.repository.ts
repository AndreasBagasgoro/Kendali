import { and, eq, gte, lte, sql } from 'drizzle-orm';
import type { DbExecutor } from '../../../core/database/client';
import { categoriesTable } from '../../finance/schema/category.schema';
import { transactionsTable } from '../../finance/schema/transaction.schema';

interface Period {
  from: string;
  to: string;
}

const { type, amount, feeAmount, txDate, categoryId, userId: owner } = transactionsTable;

const inPeriod = (userId: string, { from, to }: Period) =>
  and(eq(owner, userId), gte(txDate, from), lte(txDate, to));

/** Pengeluaran per kategori, terbesar lebih dulu. Belum memuat biaya admin. */
export async function sumExpensesByCategory(userId: string, period: Period, executor: DbExecutor) {
  const total = sql<string>`sum(${amount})`;
  return executor
    .select({
      categoryId,
      name: sql<string>`coalesce(${categoriesTable.name}, 'Tanpa kategori')`,
      amount: total,
    })
    .from(transactionsTable)
    .leftJoin(categoriesTable, eq(categoriesTable.categoryId, categoryId))
    .where(and(inPeriod(userId, period), eq(type, 'expense')))
    .groupBy(categoryId, categoriesTable.name)
    .orderBy(sql`${total} DESC`, categoriesTable.name);
}

export async function sumFees(userId: string, period: Period, executor: DbExecutor): Promise<string> {
  const [row] = await executor
    .select({ total: sql<string>`coalesce(sum(${feeAmount}), 0.00)` })
    .from(transactionsTable)
    .where(inPeriod(userId, period));
  return row.total;
}

/** Hanya bulan yang punya transaksi. Biaya admin termasuk pengeluaran. */
export async function sumByMonth(userId: string, period: Period, executor: DbExecutor) {
  const month = sql<string>`to_char(${txDate}, 'YYYY-MM')`;
  return executor
    .select({
      month,
      income: sql<string>`coalesce(sum(${amount}) filter (where ${type} = 'income'), 0.00)`,
      expense: sql<string>`coalesce(sum(${amount}) filter (where ${type} = 'expense'), 0.00) + coalesce(sum(${feeAmount}), 0.00)`,
    })
    .from(transactionsTable)
    .where(inPeriod(userId, period))
    .groupBy(sql`1`);
}
