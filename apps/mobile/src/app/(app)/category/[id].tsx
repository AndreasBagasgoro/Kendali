import { updateCategorySchema } from '@kendali/shared-schema';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Text } from 'react-native';
import { Button } from '@/components/button';
import { CategoryIconField } from '@/components/category-icon-field';
import { DeleteCategory } from '@/components/delete-category';
import { ErrorMessage } from '@/components/error-message';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { type Category, updateCategory } from '@/lib/finance';
import { useCategories } from '@/lib/queries';
import { useForm } from '@/lib/use-form';
import { useKept } from '@/lib/use-kept';

const header = <BackHeader title="Ubah kategori" />;

function EditCategory({ category }: { category: Category }) {
  const router = useRouter();
  const form = useForm(
    updateCategorySchema,
    { name: category.name, icon: category.icon ?? 'other' },
    async (input) => {
      await updateCategory(category.categoryId, input);
      router.back();
    },
  );
  return (
    <Screen header={header}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={form.submit}
        {...form.field('name')}
      />
      <CategoryIconField {...form.field('icon')} />
      <Button title="Simpan" busy={form.isBusy} onPress={form.submit} />
      <DeleteCategory category={category} />
    </Screen>
  );
}

export default function CategoryPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const categories = useCategories();
  const category = useKept(categories.data?.find(({ categoryId }) => categoryId === id));

  if (category) return <EditCategory category={category} />;
  return (
    <Screen header={header}>
      {categories.data ? (
        <Text className="font-regular text-body text-ink">Kategori ini tidak ditemukan.</Text>
      ) : (
        <LoadState queries={[categories]} />
      )}
    </Screen>
  );
}
