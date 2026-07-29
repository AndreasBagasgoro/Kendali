import * as userRepository from '../repository/user.repository';
import * as authModule from '../../auth';


/**
 * Mencari user berdasarkan Email.
 * Digunakan untuk proses login dan validasi duplikasi.
 */
export async function getUserByEmail(email: string) {
  return userRepository.findUserByEmail(email);
}

/**
 * Mencari user berdasarkan ID.
 * Digunakan untuk mengambil profile atau refresh token.
 */
export async function getUserById(userId: string) {
  return userRepository.findUserById(userId);
}



/**
 * Membuat user baru.
 * Berisi business logic terkait user sebelum disimpan ke DB.
 */
export async function createNewUser(data: { email: string; name: string }) {
  // Jika ke depannya ada logika seperti validasi email, sanitize nama,
  // penambahan log, atau set role default, lakukan di SINI (Service), bukan di Repo.
  return userRepository.createUser(data);
}

/**
 * Mengganti password user.
 * Mendelegasikan logika kriptografi dan kredensial ke modul Auth.
 */
export async function changeUserPassword(userId: string, oldPass: string, newPass: string) {
  return authModule.changePassword(userId, oldPass, newPass);
}

export async function updateUserProfile(userId: string, data:{name?: string, avatarUrl?: string , currency?: string, timezone?: string}) {
  return userRepository.updateUserProfile(userId, data);
}

/**
 * Mengambil daftar provider (metode login) yang tertaut ke akun user.
 */
export async function getUserIdentities(userId: string) {
  return authModule.getUserProviders(userId);
}

