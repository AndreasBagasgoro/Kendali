import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { ErrorMessage } from '@/components/error-message';
import { Icon } from '@/components/icons';
import { Group } from '@/components/list';
import { BackHeader, Screen } from '@/components/screen';
import { updateProfile } from '@/lib/account';
import { formError } from '@/lib/form-error';
import { useProfile } from '@/lib/queries';
import { queryClient } from '@/lib/query-client';
import { timezoneOptions } from '@/lib/timezone';

export default function EditTimezone() {
  const router = useRouter();
  const { data: profile } = useProfile();
  const [saving, setSaving] = useState<string>();
  const [error, setError] = useState<string>();
  const selected = saving ?? profile?.timezone ?? '';

  async function choose(timezone: string) {
    if (timezone === profile?.timezone) return router.back();
    setError(undefined);
    setSaving(timezone);
    try {
      queryClient.setQueryData(['profile'], await updateProfile({ timezone }));
      router.back();
    } catch (cause) {
      setError(formError(cause).form);
      setSaving(undefined);
    }
  }

  return (
    <Screen header={<BackHeader title="Zona waktu" />}>
      <ErrorMessage message={error} />
      <Text className="font-regular text-body text-ink-soft">
        Dipakai untuk menentukan kapan harimu berganti.
      </Text>
      <Group>
        {timezoneOptions(selected).map(({ value, label }) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: value === selected, disabled: !!saving }}
            disabled={!!saving}
            onPress={() => choose(value)}
            className="min-h-[52px] flex-row items-center gap-2 py-2 active:opacity-60"
          >
            <Text className="flex-1 font-strong text-body text-ink">{label}</Text>
            {value === selected && <Icon name="check" color="#1F3C9A" />}
          </Pressable>
        ))}
      </Group>
    </Screen>
  );
}
