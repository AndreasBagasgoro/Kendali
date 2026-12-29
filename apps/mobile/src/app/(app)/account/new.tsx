import { createAccountSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { AccountTypeField } from '@/components/account-type-field';
import { BalanceField } from '@/components/balance-field';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { createAccount } from '@/lib/finance';
import { useForm } from '@/lib/use-form';

export default function NewAccount() {
  const router = useRouter();
  const form = useForm(
    createAccountSchema,
    { name: '', type: 'bank', initialBalance: '0' },
    async (input) => {
      await createAccount(input);
      router.back();
    },
  );
  const balance = form.field('initialBalance');

  return (
    <Screen header={<BackHeader title="Tambah akun" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField label="Nama akun" placeholder="Misalnya BCA atau GoPay" autoCapitalize="words" {...form.field('name')} />
      <AccountTypeField {...form.field('type')} />
      <BalanceField
        label="Saldo saat ini"
        hint="Isi sesuai uang yang ada sekarang."
        selectTextOnFocus
        onSubmitEditing={form.submit}
        {...balance}
        onChangeText={(value) => balance.onChangeText(value || '0')}
      />
      <Button title="Simpan akun" busy={form.isBusy} onPress={form.submit} />
    </Screen>
  );
}
