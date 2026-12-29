import { type Ref, useState } from 'react';
import { Pressable, Text, TextInput, type TextInputInstance, type TextInputProps, View } from 'react-native';
import { Icon } from './icons';

interface TextFieldProps extends Omit<TextInputProps, 'secureTextEntry'> {
  label: string;
  /** Kolom ditandai merah. Teks kosong berarti pesannya sudah ada di atas formulir. */
  error?: string;
  hint?: string;
  isPassword?: boolean;
  /** Teks tetap di depan isian, misalnya "Rp". */
  prefix?: string;
  ref?: Ref<TextInputInstance>;
}

export function TextField({ label, error, hint, isPassword = false, prefix, ...input }: TextFieldProps) {
  const [isHidden, setHidden] = useState(true);
  const [isFocused, setFocused] = useState(false);
  const isInvalid = error !== undefined;
  const border = isInvalid ? 'border-danger' : isFocused ? 'border-link' : 'border-line';

  return (
    <View className="gap-2">
      <Text className="font-strong text-note text-ink">{label}</Text>
      <View
        className={`min-h-[54px] flex-row items-center rounded-[18px] bg-white/80 pl-[18px] pr-1.5 ${border}`}
        style={{ borderWidth: isInvalid || isFocused ? 1.5 : 1 }}
      >
        {prefix && <Text className="font-regular text-[16px] text-ink">{prefix}</Text>}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          placeholderTextColor="#3A4C6E"
          selectionColor="#1F3C9A"
          className="min-h-[52px] flex-1 font-regular text-[16px] text-ink"
          {...input}
          {...(isPassword && { autoCapitalize: 'none', autoCorrect: false })}
          secureTextEntry={isPassword && isHidden}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {isPassword && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isHidden ? 'Lihat password' : 'Sembunyikan password'}
            onPress={() => setHidden(!isHidden)}
            className="h-11 w-11 items-center justify-center"
          >
            <Icon name={isHidden ? 'eye' : 'eyeOff'} color="#0F2544" />
          </Pressable>
        )}
      </View>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="font-strong text-note text-danger">
          {error}
        </Text>
      ) : (
        hint && <Text className="font-regular text-note text-ink-soft">{hint}</Text>
      )}
    </View>
  );
}
