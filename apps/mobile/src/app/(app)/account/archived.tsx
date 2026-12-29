import { useState } from 'react';
import { Text } from 'react-native';
import { accountTypeLooks } from '@/components/account-type-field';
import { ErrorMessage } from '@/components/error-message';
import { ItemRow, TextButton } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { updateAccount } from '@/lib/finance';
import { formatMoney } from '@/lib/money';
import { useAccounts } from '@/lib/queries';
import { useAction } from '@/lib/use-form';

export default function ArchivedAccounts() {
  const accounts = useAccounts();
  const { errors, isBusy, run } = useAction();
  const [restoring, setRestoring] = useState<string>();
  const archived = accounts.data?.filter((account) => account.isArchived);

  function restore(accountId: string) {
    setRestoring(accountId);
    void run(() => updateAccount(accountId, { isArchived: false }));
  }

  return (
    <Screen isDense header={<BackHeader title="Akun diarsipkan" />}>
      <ErrorMessage message={errors.form} />
      {!archived && <LoadState queries={[accounts]} />}
      {archived && (
        <Text className="font-regular text-body text-ink-soft">
          {archived.length > 0
            ? 'Akun di sini tidak bisa dipilih untuk transaksi baru.'
            : 'Tidak ada akun yang diarsipkan.'}
        </Text>
      )}
      {archived?.map(({ accountId, name, type, currentBalance }) => (
        <ItemRow
          key={accountId}
          icon={accountTypeLooks[type].icon}
          name={name}
          detail={formatMoney(currentBalance)}
        >
          <TextButton
            title={isBusy && restoring === accountId ? 'Memulihkan' : 'Pulihkan'}
            label={`Pulihkan ${name}`}
            isBusy={isBusy}
            onPress={() => restore(accountId)}
          />
        </ItemRow>
      ))}
    </Screen>
  );
}
