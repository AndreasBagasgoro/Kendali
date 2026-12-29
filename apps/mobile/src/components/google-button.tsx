import { loginWithGoogle } from '@/lib/auth';
import { getGoogleIdToken, isGoogleAvailable } from '@/lib/google';
import { Button } from './button';

interface GoogleButtonProps {
  isBusy: boolean;
  /** Menjalankan login dan menampilkan kesalahannya. */
  run: (action: () => Promise<unknown>) => void;
}

/** Tidak tampil di Expo Go, karena login Google memerlukan kode native. */
export function GoogleButton({ isBusy, run }: GoogleButtonProps) {
  if (!isGoogleAvailable()) return null;
  return (
    <Button
      variant="google"
      title="Lanjut dengan Google"
      busy={isBusy}
      onPress={() =>
        run(async () => {
          const idToken = await getGoogleIdToken();
          if (idToken) await loginWithGoogle(idToken);
        })
      }
    />
  );
}
