import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/button';
import { categoryTypes } from '@/components/category-icon-field';
import { Group, Row } from '@/components/list';
import { LoadState } from '@/components/load-state';
import { BackHeader, Screen } from '@/components/screen';
import { SegmentField } from '@/components/segment-field';
import type { Category } from '@/lib/finance';
import { useCategories } from '@/lib/queries';

export default function Categories() {
  const router = useRouter();
  const categories = useCategories();
  const [type, setType] = useState<Category['type']>('expense');
  const shown = categories.data?.filter((category) => category.type === type);

  return (
    <Screen
      isDense
      header={
        <View className="gap-3 pb-5">
          <BackHeader title="Kategori" isTight />
          <SegmentField label="Jenis kategori" options={categoryTypes} value={type} onChange={setType} />
        </View>
      }
    >
      {!shown && <LoadState queries={[categories]} />}
      {shown?.length === 0 && (
        <Text className="font-regular text-body text-ink-soft">
          {type === 'expense' ? 'Belum ada kategori pengeluaran.' : 'Belum ada kategori pemasukan.'}
        </Text>
      )}
      {shown && shown.length > 0 && (
        <Group>
          {shown.map(({ categoryId, name, icon }) => (
            <Row
              key={categoryId}
              name={name}
              leadIcon={icon ?? 'other'}
              icon="next"
              onPress={() => router.push({ pathname: '/category/[id]', params: { id: categoryId } })}
            />
          ))}
        </Group>
      )}
      {shown && (
        <View className="pt-2">
          <Button
            title="Tambah kategori"
            onPress={() => router.push({ pathname: '/category/new', params: { type } })}
          />
        </View>
      )}
    </Screen>
  );
}
