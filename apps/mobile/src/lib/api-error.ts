export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Jaringan putus atau server bermasalah, bukan permintaan yang salah. */
  get isTemporary(): boolean {
    return this.status === 0 || this.status >= 500;
  }
}

export const networkError = () =>
  new ApiError(0, 'NETWORK_ERROR', 'Tidak bisa terhubung ke server. Periksa koneksi internetmu.');
