import * as SecureStore from 'expo-secure-store';

const KEY = 'kendali.refreshToken';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** Refresh token di Keychain (iOS) atau Keystore (Android). */
export const secureSession = {
  load: () => SecureStore.getItemAsync(KEY, options),
  save: (refreshToken: string) => SecureStore.setItemAsync(KEY, refreshToken, options),
  clear: () => SecureStore.deleteItemAsync(KEY, options),
};
