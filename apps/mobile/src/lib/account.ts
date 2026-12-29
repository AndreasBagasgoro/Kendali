import type { ChangePasswordInput, UpdateProfileInput } from '@kendali/shared-schema';
import { useSession } from '../stores/session';
import { api } from './api';

export interface Profile {
  userId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  currency: string;
  timezone: string;
}

export const getProfile = () => api<Profile>('/users/me');

export const updateProfile = (input: UpdateProfileInput) =>
  api<Profile>('/users/me', { method: 'PATCH', body: input });

/** Server mencabut semua sesi, jadi ponsel ini juga harus masuk lagi. */
export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await api('/users/me/password', { method: 'PATCH', body: input });
  await useSession.getState().signOut();
}

export async function addPassword(password: string): Promise<void> {
  await api('/users/me/identities/password', { method: 'POST', body: { password } });
}

export async function linkGoogle(idToken: string): Promise<void> {
  await api('/users/me/identities/google', { method: 'POST', body: { idToken } });
}

export type SignInMethod = 'password' | 'google' | 'apple';

export const getSignInMethods = () => api<SignInMethod[]>('/users/me/identities');
