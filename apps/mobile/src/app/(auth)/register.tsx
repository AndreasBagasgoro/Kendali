import { registerSchema } from '@kendali/shared-schema';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { GoogleButton } from '@/components/google-button';
import { BackHeader, Screen } from '@/components/screen';
import { SignInLink } from '@/components/sign-in-link';
import { TextField } from '@/components/text-field';
import { register } from '@/lib/auth';
import { useForm } from '@/lib/use-form';

export default function Register() {
  const router = useRouter();
  const form = useForm(registerSchema, { name: '', email: '', password: '' }, register);
  const email = useRef<TextInputInstance>(null);
  const password = useRef<TextInputInstance>(null);

  return (
    <Screen header={<BackHeader title="Daftar" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Nama"
        placeholder="Tulis namamu"
        autoComplete="name"
        textContentType="name"
        autoCapitalize="words"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => email.current?.focus()}
        {...form.field('name')}
      />
      <TextField
        ref={email}
        label="Email"
        placeholder="Tulis emailmu"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => password.current?.focus()}
        {...form.field('email')}
      />
      <TextField
        ref={password}
        label="Password"
        placeholder="Buat password"
        hint="Minimal 8 karakter"
        isPassword
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={form.submit}
        {...form.field('password')}
      />
      <View className="gap-3 pt-2">
        <Button title="Daftar" busy={form.isBusy} onPress={form.submit} />
        <GoogleButton isBusy={form.isBusy} run={form.run} />
        <SignInLink onPress={() => router.replace('/login')} />
      </View>
    </Screen>
  );
}
