export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }

  /** Jaringan putus atau server bermasalah, bukan permintaan yang salah. */
  get isTemporary(): boolean {
    return this.status === 0 || this.status >= 500
  }
}

export const networkError = () =>
  new ApiError(0, 'NETWORK_ERROR', 'Tidak bisa terhubung ke server. Periksa koneksi internetmu.')

export const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Terjadi kesalahan. Coba lagi.'
