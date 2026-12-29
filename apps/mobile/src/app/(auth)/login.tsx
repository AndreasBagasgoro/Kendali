import { loginSchema } from '@kendali/shared-schema';
import { useRef } from 'react';
import { type TextInputInstance, View } from 'react-native';
import { Button } from '@/components/button';
import { ErrorMessage } from '@/components/error-message';
import { GoogleButton } from '@/components/google-button';
import { BackHeader, Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { login } from '@/lib/auth';
import { useForm } from '@/lib/use-form';

export default function Login() {
  const form = useForm(loginSchema, { email: '', password: '' }, login);
  const password = useRef<TextInputInstance>(null);

  return (
    <Screen header={<BackHeader title="Masuk" />}>
      <ErrorMessage message={form.errors.form} />
      <TextField
        label="Email"
        placeholder="Tulis emailmu"
        autoComplete="email"
        textContentType="username"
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
        placeholder="Tulis passwordmu"
        isPassword
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={form.submit}
        {...form.field('password')}
      />
      <View className="gap-3 pt-2">
        <Button title="Masuk" busy={form.isBusy} onPress={form.submit} />
        <GoogleButton isBusy={form.isBusy} run={form.run} />
      </View>
    </Screen>
  );
}
