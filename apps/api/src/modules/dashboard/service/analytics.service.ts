import { db } from '../../../core/database/client';
import { AppError } from '../../../core/errors/app-error';
import { addMonths, lastDayOf } from '../../../core/time/calendar';
import { dateIn } from '../../../core/time/date-in';
import { summarize } from '../../finance/repository/transaction.repository';
import { getUserById } from '../../users';
import * as repo from '../repository/analytics.repository';

const TREND_MONTHS = 12;

/** Bagian pemasukan yang tidak dibelanjakan, dalam persen bulat. Kosong bila tidak ada pemasukan. */
function savingsRateOf(income: string, expense: string): number | null {
  const earned = Number(income);
  return earned === 0 ? null : Math.round(((earned - Number(expense)) / earned) * 100);
}

async function currentMonth(userId: string): Promise<string> {
  const user = await getUserById(userId);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  return dateIn(user.timezone).slice(0, 7);
}

export async function getMonthlyReport(userId: string, requestedMonth?: string) {
  const month = requestedMonth ?? (await currentMonth(userId));
  const period = { from: `${month}-01`, to: lastDayOf(month) };
  const months = Array.from({ length: TREND_MONTHS }, (_, index) => addMonths(month, index + 1 - TREND_MONTHS));

  // Semua angka dibaca dari keadaan yang sama, supaya jumlahnya selalu cocok.
  return db.transaction(
    async (tx) => {
      const totals = await summarize(userId, period, tx);
      const categories = await repo.sumExpensesByCategory(userId, period, tx);
      const fees = await repo.sumFees(userId, period, tx);
      const found = await repo.sumByMonth(userId, { from: `${months[0]}-01`, to: period.to }, tx);

      const feeRow = { categoryId: null, name: 'Biaya admin', amount: fees };
      return {
        month,
        ...totals,
        savingsRate: savingsRateOf(totals.income, totals.expense),
        expenses: Number(fees) === 0
          ? categories
          : [...categories, feeRow].sort((one, other) => Number(other.amount) - Number(one.amount)),
        trend: months.map((item) => found.find((row) => row.month === item) ?? { month: item, income: '0.00', expense: '0.00' }),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
