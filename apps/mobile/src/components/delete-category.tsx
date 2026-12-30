import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { ApiError } from '@/lib/api-error';
import { type Category, deleteCategory, refreshFinance } from '@/lib/finance';
import { useCategories, useTransactions } from '@/lib/queries';
import { useAction } from '@/lib/use-form';
import { Button } from './button';
import { ErrorMessage } from './error-message';
import { Group, Row } from './list';
import { categoryOptions, OptionList } from './option-list';
import { Sheet } from './sheet';

/** Menghapus kategori, dan memindahkan transaksinya lebih dulu bila masih dipakai. */
export function DeleteCategory({ category }: { category: Category }) {
  const router = useRouter();
  const { categoryId, name, type } = category;
  const { errors, isBusy, run } = useAction();
  const usage = useTransactions({ categoryId, limit: 1 });
  const categories = useCategories();
  const [view, setView] = useState<'confirm' | 'pick'>();
  const [wasRefused, setRefused] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const close = () => setView(undefined);

  // Bila pemakaiannya belum diketahui, server yang menolak dan pemindahan baru ditawarkan.
  const isUsed = wasRefused || Boolean(usage.data?.items.length);
  const others = categories.data?.filter((item) => item.type === type && item.categoryId !== categoryId) ?? [];
  const target =
    others.find((item) => item.categoryId === chosen) ?? others.find(({ icon }) => icon === 'other') ?? others[0];

  function remove() {
    close();
    void run(async () => {
      try {
        await deleteCategory(categoryId, isUsed ? target?.categoryId : undefined);
        router.back();
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'CATEGORY_IN_USE') throw error;
        setRefused(true);
        setView('confirm');
      } finally {
        void refreshFinance();
      }
    });
  }

  function content() {
    if (view === 'pick') {
      return (
        <>
          <OptionList
            options={categoryOptions(others)}
            value={target?.categoryId ?? ''}
            onSelect={(value) => {
              setChosen(value);
              setView('confirm');
            }}
          />
          <Button variant="secondary" title="Batal" onPress={() => setView('confirm')} />
        </>
      );
    }
    if (isUsed && !target) {
      return (
        <>
          <Text className="mb-2 font-regular text-body text-ink-soft">
            Kategori ini masih dipakai, dan belum ada kategori lain untuk menampung transaksinya. Tambah kategori lain
            dulu.
          </Text>
          <Button variant="secondary" title="Tutup" onPress={close} />
        </>
      );
    }
    return (
      <>
        <Text className="mb-2 font-regular text-body text-ink-soft">
          {isUsed
            ? 'Kategori ini masih dipakai. Pilih kategori lain untuk menampung transaksinya.'
            : 'Kategori ini belum dipakai transaksi apa pun. Setelah dihapus, kategori ini tidak bisa dikembalikan.'}
        </Text>
        {isUsed && target && (
          <Group>
            <Row name="Pindahkan ke" value={target.name} icon="next" onPress={() => setView('pick')} />
          </Group>
        )}
        <Button variant="danger" title={isUsed ? 'Pindahkan dan hapus' : 'Hapus'} onPress={remove} />
        <Button variant="secondary" title="Batal" onPress={close} />
      </>
    );
  }

  return (
    <>
      <ErrorMessage message={errors.form} />
      <Button variant="quietDanger" title="Hapus kategori" busy={isBusy} onPress={() => setView('confirm')} />
      <Sheet
        isOpen={view !== undefined}
        title={view === 'pick' ? 'Pindahkan ke' : `Hapus kategori ${name}?`}
        onClose={view === 'pick' ? () => setView('confirm') : close}
      >
        {content()}
      </Sheet>
    </>
  );
}
