import { db, type DbExecutor } from '../../../core/database/client';
import { AppError } from '../../../core/errors/app-error';
import * as userRepository from '../repository/user.repository';
import * as authModule from '../../auth';
import { createDefaultCategories, hasAccounts } from '../../finance';

export async function getUserByEmail(email: string, executor?: DbExecutor) {
  return userRepository.findUserByEmail(email, executor);
}

export async function getUserById(userId: string) {
  return userRepository.findUserById(userId);
}

export async function lockUserProfile(userId: string, mode: 'share' | 'update', tx: DbExecutor) {
  const user = await userRepository.lockUser(userId, mode, tx);
  if (!user) throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  return user;
}

/** Pengguna dan kategori bawaannya tersimpan bersama atau tidak sama sekali. */
export async function createNewUser(data: { email: string; name: string; avatarUrl?: string }, executor?: DbExecutor) {
  const create = async (tx: DbExecutor) => {
    const user = await userRepository.createUser(data, tx);
    await createDefaultCategories(user.userId, tx);
    return user;
  };
  return executor ? create(executor) : db.transaction(create);
}

export async function changeUserPassword(userId: string, oldPass: string, newPass: string) {
  return authModule.changePassword(userId, oldPass, newPass);
}

export async function updateUserProfile(userId: string, data:{name?: string, avatarUrl?: string , currency?: string, timezone?: string}) {
  if (!data.currency) return userRepository.updateUserProfile(userId, data);

  return db.transaction(async (tx) => {
    const user = await userRepository.lockUser(userId, 'update', tx);
    if (user && user.currency !== data.currency && (await hasAccounts(userId, tx))) {
      throw new AppError(409, 'CURRENCY_LOCKED', 'Mata uang tidak bisa diganti setelah kamu punya akun');
    }
    return userRepository.updateUserProfile(userId, data, tx);
  });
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

