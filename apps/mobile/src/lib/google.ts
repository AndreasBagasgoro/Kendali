import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import { config } from './config';

/** Google Sign-In memakai kode native yang tidak ada di Expo Go dan browser. */
export const isGoogleAvailable = (): boolean =>
  Platform.OS !== 'web' &&
  config.googleWebClientId !== '' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

/** Membuka pilihan akun Google. Hasilnya null bila pengguna membatalkan. */
export async function getGoogleIdToken(): Promise<string | null> {
  // Dimuat saat dipakai, karena memuatnya di Expo Go langsung error.
  const { GoogleSignin } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  GoogleSignin.configure({ webClientId: config.googleWebClientId });
  await GoogleSignin.hasPlayServices();

  const response = await GoogleSignin.signIn();
  if (response.type !== 'success') return null;
  if (!response.data.idToken) throw new Error('Google tidak mengirim ID token');
  return response.data.idToken;
}
