import { updateProfileSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { updateProfile } from '@/lib/account';
import { useProfile } from '@/lib/queries';
import { queryClient } from '@/lib/query-client';
import { useForm } from '@/lib/use-form';

export default function EditName() {
  const router = useRouter();
  const { data: profile } = useProfile();
  const form = useForm(updateProfileSchema, { name: profile?.name ?? '' }, async (input) => {
    queryClient.setQueryData(['profile'], await updateProfile(input));
    router.back();
  });

  return (
    <Screen header={<BackHeader title="Ubah nama" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        placeholder="Tulis namamu"
        autoFocus
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={form.submit}
        {...form.field('name')}
      />
      <View className="pt-2">
        <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
      </View>
    </Screen>
  );
}
