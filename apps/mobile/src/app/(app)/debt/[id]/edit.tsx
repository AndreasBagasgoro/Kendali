import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { DebtForm } from '@/components/debt-form';
import { RecordFallback } from '@/components/record-fallback';
import { updateDebt } from '@/lib/debts';
import { useAccounts, useContacts, useDebt, useProfile, useToday } from '@/lib/queries';
import { newRequestId } from '@/lib/save';

const title = 'Ubah catatan';

export default function EditDebt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const profile = useProfile();
  const debt = useDebt(id);
  const accounts = useAccounts();
  const contacts = useContacts();
  const today = useToday();
  // Hanya untuk melengkapi skemanya; perubahan tidak memakai kode permintaan.
  const [clientRequestId] = useState(newRequestId);

  if (!debt.data || !accounts.data || !contacts.data || !today) {
    return <RecordFallback title={title} record={debt} others={[profile, accounts, contacts]} />;
  }
  const { direction, contactId, amount, txDate, accountId, dueDate, note, splitBillId, hasPayments } = debt.data;
  return (
    <DebtForm
      title={title}
      initial={{ direction, contactId, amount, txDate, accountId, dueDate, note: note ?? '', clientRequestId }}
      contacts={contacts.data}
      // Akun arsip hanya boleh dipakai oleh catatan yang memang sudah ada di sana.
      accounts={accounts.data.filter((account) => !account.isArchived || account.accountId === accountId)}
      today={today}
      lock={splitBillId ? 'split' : hasPayments ? 'payments' : undefined}
      onSave={async ({ direction: _direction, clientRequestId: _requestId, ...input }) => {
        await updateDebt(id, input);
        router.back();
      }}
    />
  );
}
