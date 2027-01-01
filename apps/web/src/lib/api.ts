import { ApiError, networkError } from './api-error'
import { getSession, markOffline, signIn, signOut, signOutOtherTabs } from './session'

const TIMEOUT_MS = 15_000

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
}

type Envelope<T> = { success: true; data: T } | { success: false; error: { code: string; message: string } }

/** Satu permintaan ke API, tanpa memperbarui sesi. */
async function send<T>(path: string, { method = 'GET', body }: ApiOptions, headers: Record<string, string>): Promise<T> {
  let status: number
  let envelope: Envelope<T>
  try {
    const response = await fetch(`/api/v1${path}`, {
      method,
      headers: { ...headers, ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    status = response.status
    envelope = await response.json()
  } catch {
    // Termasuk balasan yang bukan dari API kita, misalnya halaman kesalahan dari server perantara.
    throw networkError()
  }
  if (!envelope.success) throw new ApiError(status, envelope.error.code, envelope.error.message)
  return envelope.data
}

/**
 * Permintaan yang membaca atau mengganti cookie sesi, bergantian di semua tab. Dua pembaruan bersamaan
 * bisa menyisakan cookie lama, dan server menganggap cookie lama sebagai token curian.
 */
const changeCookie = <T>(action: 'login' | 'refresh' | 'logout', body?: unknown): Promise<T> =>
  navigator.locks.request('kendali-sesi', () =>
    send<T>(`/auth/web/${action}`, { method: 'POST', body }, { 'X-Kendali-Web': '1' }),
  )

type RefreshResult = 'ok' | 'expired' | 'offline'

async function runRefresh(): Promise<RefreshResult> {
  try {
    const { accessToken } = await changeCookie<{ accessToken: string }>('refresh')
    // Selama menunggu, pengguna mungkin sudah menekan Keluar.
    if (getSession().status === 'signedOut') return 'expired'
    signIn(accessToken)
    return 'ok'
  } catch (error) {
    if (!(error instanceof ApiError) || error.isTemporary) return 'offline'
    signOut({ shouldReturn: true })
    return 'expired'
  }
}

let refreshing: Promise<RefreshResult> | null = null

/** Panggilan yang bersamaan berbagi satu permintaan. */
function refreshSession(): Promise<RefreshResult> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null
  })
  return refreshing
}

/** Saat halaman dibuka: masuk lagi dengan cookie yang masih berlaku. */
export async function restoreSession(): Promise<void> {
  if ((await refreshSession()) === 'offline') markOffline()
}

export async function login(input: { email: string; password: string }): Promise<void> {
  signIn((await changeCookie<{ accessToken: string }>('login', input)).accessToken)
}

/** Cookie hanya bisa dihapus server, jadi tanpa jawabannya pengguna belum benar-benar keluar. */
export async function logout(): Promise<void> {
  await changeCookie('logout')
  signOut({ shouldReturn: false })
  signOutOtherTabs()
}

const authorization = (): Record<string, string> => {
  const session = getSession()
  return session.status === 'signedIn' ? { Authorization: `Bearer ${session.accessToken}` } : {}
}

/** Permintaan atas nama pengguna. Access token yang habis diperbarui otomatis sekali. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const used = authorization()
  try {
    return await send<T>(path, options, used)
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== 'UNAUTHORIZED') throw error

    // Permintaan lain mungkin sudah memperbaruinya lebih dulu.
    if (authorization().Authorization === used.Authorization) {
      const result = await refreshSession()
      if (result === 'offline') throw networkError()
      if (result === 'expired') throw error
    }
    return send<T>(path, options, authorization())
  }
}
