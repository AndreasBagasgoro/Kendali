import { changePasswordSchema, linkPasswordSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Text, type TextInputInstance, View } from 'react-native';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { addPassword, changePassword } from '@/lib/account';
import { useSignInMethods } from '@/lib/queries';
import { queryClient } from '@/lib/query-client';
import { useForm } from '@/lib/use-form';

function ChangePassword() {
  const form = useForm(changePasswordSchema, { oldPassword: '', newPassword: '' }, changePassword);
  const newPassword = useRef<TextInputInstance>(null);

  return (
    <Screen header={<BackHeader title="Ganti password" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Password lama"
        placeholder="Tulis password lama"
        isPassword
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => newPassword.current?.focus()}
        {...form.field('oldPassword')}
      />
      <TextField
        ref={newPassword}
        label="Password baru"
        placeholder="Buat password baru"
        hint="Minimal 8 karakter"
        isPassword
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={form.submit}
        {...form.field('newPassword')}
      />
      <Text className="font-regular text-note text-ink-soft">
        Setelah diganti, kamu perlu masuk lagi di semua perangkat, termasuk ponsel ini.
      </Text>
      <View className="pt-2">
        <Button title="Ganti password" busy={form.isBusy} onPress={form.submit} />
      </View>
    </Screen>
  );
}

/** Untuk akun yang selama ini hanya masuk dengan Google. */
function CreatePassword() {
  const router = useRouter();
  const form = useForm(linkPasswordSchema, { password: '' }, async ({ password }) => {
    await addPassword(password);
    await queryClient.invalidateQueries({ queryKey: ['sign-in-methods'] });
    router.back();
  });

  return (
    <Screen header={<BackHeader title="Buat password" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Password baru"
        placeholder="Buat password baru"
        hint="Minimal 8 karakter"
        isPassword
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={form.submit}
        {...form.field('password')}
      />
      <View className="pt-2">
        <Button title="Buat password" busy={form.isBusy} onPress={form.submit} />
      </View>
    </Screen>
  );
}

export default function Password() {
  const { data: methods } = useSignInMethods();
  return methods?.includes('password') === false ? <CreatePassword /> : <ChangePassword />;
}
