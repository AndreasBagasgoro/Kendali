import { createCategorySchema } from '@kendali/shared-schema';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Button } from '@/components/button';
import { CategoryIconField, categoryTypes } from '@/components/category-icon-field';
import { ErrorMessage } from '@/components/error-message';
import { BackHeader, Screen } from '@/components/screen';
import { SegmentField } from '@/components/segment-field';
import { TextField } from '@/components/text-field';
import { createCategory } from '@/lib/finance';
import { useForm } from '@/lib/use-form';

export default function NewCategory() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const form = useForm(
    createCategorySchema,
    { name: '', type: params.type === 'income' ? 'income' : 'expense', icon: 'other' },
    async (input) => {
      await createCategory(input);
      router.back();
    },
  );

  return (
    <Screen
      header={
        <View className="gap-3 pb-5">
          <BackHeader title="Tambah kategori" isTight />
          <SegmentField
            label="Jenis kategori"
            options={categoryTypes}
            value={form.values.type}
            onChange={(type) => form.change({ type })}
          />
        </View>
      }
    >
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        placeholder="Misalnya Langganan"
        autoFocus
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={form.submit}
        {...form.field('name')}
      />
      <CategoryIconField {...form.field('icon')} />
      <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
    </Screen>
  );
}
