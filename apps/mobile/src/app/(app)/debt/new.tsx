import { useRouter } from 'expo-router';
import { useState } from 'react';
import { DebtForm } from '@/components/debt-form';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { createDebt } from '@/lib/debts';
import { useAccounts, useContacts, useLastAccount, useProfile, useToday } from '@/lib/queries';
import { newRequestId } from '@/lib/save';

const title = 'Catat utang-piutang';

export default function NewDebt() {
  const router = useRouter();
  const profile = useProfile();
  const accounts = useAccounts();
  const contacts = useContacts();
  const lastAccount = useLastAccount();
  const today = useToday();
  // Satu kode untuk satu layar, supaya menekan Simpan lagi tidak mencatat dua kali.
  const [clientRequestId] = useState(newRequestId);

  if (!accounts.data || !contacts.data || lastAccount.data === undefined || !today) {
    return (
      <Screen header={<BackHeader title={title} />}>
        <LoadState queries={[profile, accounts, contacts]} />
      </Screen>
    );
  }

  const active = accounts.data.filter((account) => !account.isArchived);
  const account = active.find(({ accountId }) => accountId === lastAccount.data) ?? active[0];
  return (
    <DebtForm
      isNew
      title={title}
      initial={{
        direction: 'receivable',
        contactId: '',
        amount: '',
        txDate: today,
        accountId: account?.accountId ?? null,
        dueDate: null,
        note: '',
        clientRequestId,
      }}
      contacts={contacts.data}
      accounts={active}
      today={today}
      onSave={async (input) => {
        await createDebt(input);
        router.back();
      }}
    />
  );
}
