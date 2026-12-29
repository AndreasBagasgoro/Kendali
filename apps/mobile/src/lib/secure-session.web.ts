const KEY = 'kendali.refreshToken';

/**
 * Pengganti Keychain/Keystore untuk melihat aplikasi di browser saat pengembangan.
 * Browser tidak punya tempat yang aman untuk token, jadi aplikasi rilis menolaknya.
 * Sesi hilang saat tab ditutup.
 */
export const secureSession = {
  load: async (): Promise<string | null> => (__DEV__ ? sessionStorage.getItem(KEY) : null),
  save: async (refreshToken: string): Promise<void> => {
    if (!__DEV__) throw new Error('Versi browser hanya untuk pengembangan');
    sessionStorage.setItem(KEY, refreshToken);
  },
  clear: async (): Promise<void> => {
    if (__DEV__) sessionStorage.removeItem(KEY);
  },
};
