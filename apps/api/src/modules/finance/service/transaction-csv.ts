import type { ExportTransactionsInput } from '@kendali/shared-schema';
import { AppError } from '../../../core/errors/app-error';
import * as repo from '../repository/transaction.repository';
import { getAccounts } from './account.service';
import { getCategories } from './category.service';

const MAX_ROWS = 25_000;

const header = ['Tanggal', 'Jenis', 'Akun', 'Akun tujuan', 'Kategori', 'Nominal', 'Biaya admin', 'Teman', 'Catatan'];

const typeNames: Record<repo.Transaction['type'], string> = {
  income: 'Pemasukan',
  expense: 'Pengeluaran',
  transfer_out: 'Transfer',
  transfer_in: 'Transfer',
  adjustment_in: 'Penyesuaian masuk',
  adjustment_out: 'Penyesuaian keluar',
  debt_in: 'Utang-piutang masuk',
  debt_out: 'Utang-piutang keluar',
};

/** Teks dari pengguna. Awalan yang dianggap rumus oleh Excel dibuat menjadi teks biasa. */
function textCell(value: string | null | undefined): string {
  const text = value ?? '';
  const safe = /^[=+\-@\t\r\n]/.test(text) ? `'${text}` : text;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Excel berbahasa Indonesia memakai koma untuk desimal. */
const moneyCell = (value: string) => value.replace('.', ',');

/** CSV untuk Excel berbahasa Indonesia: dipisah titik koma, dengan BOM supaya terbaca sebagai UTF-8. */
export async function exportTransactions(userId: string, filter: ExportTransactionsInput): Promise<string> {
  const [rows, accounts, categories] = await Promise.all([
    repo.findTransactions(userId, { ...filter, limit: MAX_ROWS + 1 }, null),
    getAccounts(userId),
    getCategories(userId),
  ]);
  if (rows.length > MAX_ROWS) {
    throw new AppError(400, 'EXPORT_TOO_LARGE', 'Transaksi terlalu banyak untuk satu file. Persempit tanggalnya');
  }

  const accountNames = new Map(accounts.map((account) => [account.accountId, account.name]));
  const categoryNames = new Map(categories.map((category) => [category.categoryId, category.name]));
  const accountCell = (id: string | null) => textCell(id && accountNames.get(id));

  const lines = rows.map(({ item }) => {
    // Dilihat dari sisi mana pun, transfer ditulis dari akun asal ke akun tujuan.
    const [from, to] =
      item.type === 'transfer_in'
        ? [item.counterpartAccountId, item.accountId]
        : [item.accountId, item.counterpartAccountId];
    return [
      item.txDate,
      typeNames[item.type],
      accountCell(from),
      accountCell(to),
      textCell(item.categoryId && categoryNames.get(item.categoryId)),
      moneyCell(item.amount),
      moneyCell(item.feeAmount),
      textCell(item.contactName),
      textCell(item.note),
    ].join(';');
  });
  return `\uFEFF${[header.join(';'), ...lines].map((line) => `${line}\r\n`).join('')}`;
}
