import { useRouter } from 'expo-router';
import { useState } from 'react';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { SplitForm } from '@/components/split-form';
import { createSplit } from '@/lib/debts';
import { useAccounts, useCategories, useContacts, useLastAccount, useProfile, useToday } from '@/lib/queries';
import { newRequestId } from '@/lib/save';

const title = 'Split bill';

export default function NewSplit() {
  const router = useRouter();
  const profile = useProfile();
  const accounts = useAccounts();
  const categories = useCategories();
  const contacts = useContacts();
  const lastAccount = useLastAccount();
  const today = useToday();
  // Satu kode untuk satu layar, supaya menekan Simpan lagi tidak mencatat dua kali.
  const [clientRequestId] = useState(newRequestId);

  if (!accounts.data || !categories.data || !contacts.data || lastAccount.data === undefined || !today) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <LoadState queries={[profile, accounts, categories, contacts]} />
      </Screen>
    );
  }

  const active = accounts.data.filter((account) => !account.isArchived);
  const account = active.find(({ accountId }) => accountId === lastAccount.data) ?? active[0];
  return (
    <SplitForm
      isNew
      title={title}
      initial={{
        title: '',
        total: '',
        txDate: today,
        categoryId: '',
        accountId: account?.accountId ?? '',
        payerId: '',
        people: { friendIds: [], isEven: true, amounts: {} },
        clientRequestId,
      }}
      contacts={contacts.data}
      accounts={active}
      categories={categories.data}
      today={today}
      onSave={async (input) => {
        await createSplit(input);
        router.back();
      }}
    />
  );
}
