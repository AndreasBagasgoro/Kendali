import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { RecordFallback } from '@/components/record-fallback';
import { SplitForm } from '@/components/split-form';
import { type Split, updateSplit } from '@/lib/debts';
import { isSameMoney } from '@/lib/money';
import { useAccounts, useCategories, useContacts, useProfile, useSplit, useToday } from '@/lib/queries';
import { newRequestId } from '@/lib/save';
import { ME, sharesOf, type SplitValues } from '@/lib/split';

const title = 'Ubah split bill';

/** Isian dari split bill yang tersimpan. Pembagian yang rata tetap mengikuti totalnya. */
function valuesOf(split: Split, clientRequestId: string): SplitValues {
  const { payer, shares } = split;
  const friendIds = shares.flatMap((share) => share.contactId ?? []);
  const amounts = Object.fromEntries(shares.map(({ contactId, amount }) => [contactId ?? ME, amount]));
  const even: SplitValues = {
    title: split.title,
    total: split.total,
    txDate: split.txDate,
    categoryId: split.categoryId ?? '',
    accountId: 'accountId' in payer ? payer.accountId : '',
    payerId: 'contactId' in payer ? payer.contactId : '',
    people: { friendIds, amounts, isEven: true },
    clientRequestId,
  };
  const isEven = sharesOf(even)?.every(({ personId, amount }) => isSameMoney(amounts[personId], amount)) ?? false;
  return { ...even, people: { ...even.people, isEven } };
}

export default function EditSplit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const profile = useProfile();
  const split = useSplit(id);
  const accounts = useAccounts();
  const categories = useCategories();
  const contacts = useContacts();
  const today = useToday();
  // Hanya untuk melengkapi skemanya; perubahan tidak memakai kode permintaan.
  const [clientRequestId] = useState(newRequestId);

  if (!split.data || !accounts.data || !categories.data || !contacts.data || !today) {
    return <RecordFallback title={title} record={split} others={[profile, accounts, categories, contacts]} />;
  }
  const initial = valuesOf(split.data, clientRequestId);
  return (
    <SplitForm
      title={title}
      initial={initial}
      contacts={contacts.data}
      // Akun arsip hanya boleh dipakai oleh catatan yang memang sudah ada di sana.
      accounts={accounts.data.filter((account) => !account.isArchived || account.accountId === initial.accountId)}
      categories={categories.data}
      today={today}
      onSave={async (input) => {
        await updateSplit(id, input);
        router.back();
      }}
    />
  );
}
