import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { resolveApiUrl } from './api-url';

// Expo mengganti process.env.EXPO_PUBLIC_* saat build, jadi namanya harus ditulis utuh.
const apiUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error('EXPO_PUBLIC_API_URL belum diisi. Salin apps/mobile/.env.example menjadi .env');
}

const isBrowser = Platform.OS === 'web';
const expoHost = isBrowser ? window.location.host : Constants.expoConfig?.hostUri;

export const config = {
  apiUrl: resolveApiUrl(apiUrl, __DEV__ ? expoHost : undefined, { isBrowser }),
  googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '',
};
