import Constants from 'expo-constants';
import { Platform } from 'react-native';

const mockGoogle = { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn() };
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: mockGoogle }));

import { getGoogleIdToken, isGoogleAvailable } from '../src/lib/google';

test('mengembalikan ID token untuk client ID web', async () => {
  mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'token' } });
  await expect(getGoogleIdToken()).resolves.toBe('token');
  expect(mockGoogle.configure).toHaveBeenCalledWith({ webClientId: 'web-client-id' });
});

test('mengembalikan null bila pengguna membatalkan', async () => {
  mockGoogle.signIn.mockResolvedValue({ type: 'cancelled', data: null });
  await expect(getGoogleIdToken()).resolves.toBeNull();
});

test('tidak tersedia di browser', () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'web');
  expect(isGoogleAvailable()).toBe(false);
  platform.restore();
});

test('tidak tersedia di Expo Go', () => {
  expect(isGoogleAvailable()).toBe(true);
  jest.replaceProperty(Constants, 'executionEnvironment', 'storeClient' as never);
  expect(isGoogleAvailable()).toBe(false);
});
