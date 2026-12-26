import type { DbExecutor } from '../../../core/database/client';
import * as userRepository from '../repository/user.repository';
import * as authModule from '../../auth';

export async function getUserByEmail(email: string, executor?: DbExecutor) {
  return userRepository.findUserByEmail(email, executor);
}

export async function getUserById(userId: string) {
  return userRepository.findUserById(userId);
}

export async function createNewUser(data: { email: string; name: string; avatarUrl?: string }, executor?: DbExecutor) {
  return userRepository.createUser(data, executor);
}

export async function changeUserPassword(userId: string, oldPass: string, newPass: string) {
  return authModule.changePassword(userId, oldPass, newPass);
}

export async function updateUserProfile(userId: string, data:{name?: string, avatarUrl?: string , currency?: string, timezone?: string}) {
  return userRepository.updateUserProfile(userId, data);
}

export async function getUserIdentities(userId: string) {
  return authModule.getUserProviders(userId);
}

export async function linkGoogleProvider(userId: string, idToken: string) {
  return authModule.linkGoogle(userId, idToken);
}

export async function unlinkProvider(userId: string, provider: authModule.AuthProvider) {
  return authModule.unlinkProvider(userId, provider);
}

export async function linkPasswordProvider(userId: string, password: string) {
  return authModule.linkPasswordProvider(userId, password);
}

