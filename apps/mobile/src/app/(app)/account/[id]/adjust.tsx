import { adjustBalanceSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { AccountScreen } from '@/components/account-screen';
import { BalanceField } from '@/components/balance-field';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { Group, Row } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { type Account, adjustBalance } from '@/lib/finance';
import { formatMoney, subtractMoney } from '@/lib/money';
import { useForm } from '@/lib/use-form';

const TITLE = 'Sesuaikan saldo';

function describeDifference(actualBalance: string, currentBalance: string): string {
  const difference = subtractMoney(actualBalance, currentBalance);
  if (!/[1-9]/.test(difference)) return 'Saldonya sudah sama, jadi tidak ada yang dicatat.';
  return difference.startsWith('-')
    ? `Selisih ${formatMoney(difference)} akan dicatat sebagai penyesuaian, bukan pengeluaran.`
    : `Selisih +${formatMoney(difference)} akan dicatat sebagai penyesuaian, bukan pemasukan.`;
}

function AdjustForm({ account }: { account: Account }) {
  const router = useRouter();
  const { accountId, name, currentBalance } = account;
  const form = useForm(adjustBalanceSchema, { actualBalance: '' }, async (input) => {
    await adjustBalance(accountId, input);
    router.back();
  });

  return (
    <Screen header={<BackHeader title={TITLE} />}>
      <ErrorMessage message={form.errors.form} />
      <Group>
        <Row name={`Tercatat di ${name}`} value={formatMoney(currentBalance)} />
      </Group>
      <BalanceField
        label="Saldo sebenarnya"
        hint="Lihat saldo di aplikasi bank, lalu tulis di sini."
        onSubmitEditing={form.submit}
        {...form.field('actualBalance')}
      />
      {/\d/.test(form.values.actualBalance) && (
        <Text accessibilityLiveRegion="polite" className="font-regular text-body text-ink">
          {describeDifference(form.values.actualBalance, currentBalance)}
        </Text>
      )}
      <Button title="Simpan saldo" busy={form.isBusy} onPress={form.submit} />
    </Screen>
  );
}

export default function AdjustBalance() {
  return <AccountScreen title={TITLE}>{(account) => <AdjustForm account={account} />}</AccountScreen>;
}
