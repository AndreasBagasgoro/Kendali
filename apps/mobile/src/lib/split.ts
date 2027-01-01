import { type CreateSplitInput, createSplitSchema, splitEvenly } from '@kendali/shared-schema';
import { z } from 'zod';
import type { Category } from './finance';
import { isZero } from './money';

export interface SplitValues {
  title: string;
  total: string;
  txDate: string;
  categoryId: string;
  accountId: string;
  /** Teman yang membayar; kosong berarti pengguna. */
  payerId: string;
  people: {
    friendIds: string[];
    isEven: boolean;
    /** Nominal per orang bila tidak dibagi rata. Kunci `ME` untuk pengguna. */
    amounts: Record<string, string>;
  };
  clientRequestId: string;
}

export const ME = '';

const isAmount = (value: string) => /^\d{1,13}(\.\d{1,2})?$/.test(value);

/** Bagian setiap orang, pengguna lebih dulu. `null` bila totalnya belum bisa dibagi rata. */
export function sharesOf({ total, payerId, people }: SplitValues): { personId: string; amount: string }[] | null {
  const { friendIds, isEven, amounts } = people;
  const ids = [ME, ...friendIds];
  if (!isEven) return ids.map((personId) => ({ personId, amount: amounts[personId] || '0' }));
  const even = isAmount(total) ? splitEvenly(total, ids.length) : null;
  return even && ids.map((personId) => ({ personId, amount: personId === payerId ? even.payerShare : even.share }));
}

/** Pengguna yang tidak ikut menanggung tidak punya pengeluaran, jadi tidak butuh kategori. */
export const isJoining = ({ people }: SplitValues) => people.isEven || !isZero(people.amounts[ME] || '0');

/** Mengubah isian formulir menjadi kiriman untuk API, dengan pesan pada isian yang tampil di layar. */
export const splitFormSchema = (categories: Category[]) =>
  z.custom<SplitValues>().transform((values, context): CreateSplitInput => {
    const shares = sharesOf(values);
    const needsCategory = isJoining(values);
    const category = needsCategory ? categories.find(({ categoryId }) => categoryId === values.categoryId) : undefined;
    const { data, error } = createSplitSchema.safeParse({
      // Keperluan boleh dikosongkan bila kategorinya sudah menjelaskan.
      title: values.title.trim() || category?.name || '',
      total: values.total,
      txDate: values.txDate,
      categoryId: category?.categoryId ?? null,
      payer: values.payerId ? { contactId: values.payerId } : { accountId: values.accountId },
      shares: (shares ?? []).map(({ personId, amount }) => ({ contactId: personId || null, amount })),
      clientRequestId: values.clientRequestId,
    });
    if (data) return data;

    const add = (field: string, message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message });
    const fields: Record<string, string> = { payer: 'accountId', shares: 'people' };
    const isMissingCategory = needsCategory && !category;
    if (values.people.friendIds.length === 0) add('people', 'Pilih minimal satu teman');
    else if (!shares && isAmount(values.total) && !isZero(values.total)) {
      add('people', 'Total terlalu kecil untuk dibagi rata');
    }
    if (isMissingCategory) add('categoryId', 'Kategori wajib dipilih');
    for (const { path, message } of error.issues) {
      const field = String(path[0]);
      // Sudah dijelaskan di atas dengan pesan yang lebih tepat.
      const isKnown = field === 'shares' ? !shares || isMissingCategory : field === 'title' && isMissingCategory;
      if (!isKnown) add(fields[field] ?? field, message);
    }
    return z.NEVER;
  });
