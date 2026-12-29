import { updateAccountSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { AccountScreen } from '@/components/account-screen';
import { AccountTypeField } from '@/components/account-type-field';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { type Account, updateAccount } from '@/lib/finance';
import { useForm } from '@/lib/use-form';

const TITLE = 'Ubah akun';

function EditForm({ account }: { account: Account }) {
  const router = useRouter();
  const { accountId, name, type } = account;
  const form = useForm(updateAccountSchema, { name, type }, async (input) => {
    await updateAccount(accountId, input);
    router.back();
  });

  return (
    <Screen header={<BackHeader title={TITLE} />}>
      <ErrorMessage message={form.errors.form} />
      <TextField label="Nama akun" autoCapitalize="words" {...form.field('name')} />
      <AccountTypeField {...form.field('type')} />
      <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
    </Screen>
  );
}

export default function EditAccount() {
  return <AccountScreen title={TITLE}>{(account) => <EditForm account={account} />}</AccountScreen>;
}
