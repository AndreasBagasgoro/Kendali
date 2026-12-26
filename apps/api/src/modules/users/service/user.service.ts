import type { DbExecutor } from '../../../core/database/client';
import * as userRepository from '../repository/user.repository';
import * as authModule from '../../auth';

export async function getUserByEmail(email: string) {
  return userRepository.findUserByEmail(email);
}

export async function getUserById(userId: string) {
  return userRepository.findUserById(userId);
}

export async function createNewUser(data: { email: string; name: string }, executor?: DbExecutor) {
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

export async function linkGoogleProvider(userId: string) {
  return authModule.googleCallbackHandler({ userId });
}

export async function linkPasswordProvider(userId: string, password: string) {
  return authModule.linkPasswordProvider(userId, password);
}

