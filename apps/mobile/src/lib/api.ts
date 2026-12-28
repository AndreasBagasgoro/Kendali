import { secureSession } from './secure-session';
import { ApiError, networkError } from './api-error';
import { config } from './config';
import { useSession } from '../stores/session';

export { ApiError } from './api-error';

const TIMEOUT_MS = 15_000;

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

type Envelope =
  | { success: true; data: unknown }
  | { success: false; error: { code: string; message: string } };

function parseEnvelope(text: string): Envelope | null {
  try {
    const value = JSON.parse(text);
    return typeof value?.success === 'boolean' ? value : null;
  } catch {
    return null;
  }
}

/** Satu permintaan ke API, tanpa memperbarui sesi. */
export async function send<T>(
  path: string,
  { method = 'GET', body, signal }: ApiOptions = {},
  accessToken: string | null = null,
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);

  let status: number;
  let envelope: Envelope | null;
  try {
    const response = await fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    status = response.status;
    envelope = parseEnvelope(await response.text());
  } catch {
    throw networkError();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }

  // Bukan balasan dari API kita, misalnya halaman error dari server perantara.
  if (!envelope) throw networkError();
  if (!envelope.success) throw new ApiError(status, envelope.error.code, envelope.error.message);
  return envelope.data as T;
}

export type RefreshResult = 'ok' | 'expired' | 'offline';

async function runRefresh(): Promise<RefreshResult> {
  try {
    const refreshToken = await secureSession.load();
    if (!refreshToken) {
      await useSession.getState().signOut();
      return 'expired';
    }

    const tokens = await send<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    });

    // Selama menunggu, pengguna mungkin sudah keluar atau masuk dengan akun lain.
    if ((await secureSession.load()) !== refreshToken) {
      return useSession.getState().status === 'signedIn' ? 'ok' : 'expired';
    }
    await useSession.getState().signIn(tokens);
    return 'ok';
  } catch (error) {
    if (error instanceof ApiError && !error.isTemporary) {
      await useSession.getState().signOut();
      return 'expired';
    }
    return 'offline';
  }
}

let refreshing: Promise<RefreshResult> | null = null;

/** Memperbarui sesi. Panggilan yang bersamaan berbagi satu permintaan. */
export function refreshSession(): Promise<RefreshResult> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Permintaan atas nama pengguna. Access token yang habis diperbarui otomatis sekali. */
export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const usedToken = useSession.getState().accessToken;
  try {
    return await send<T>(path, options, usedToken);
  } catch (error) {
    // Hanya UNAUTHORIZED yang berarti sesi habis; password salah juga dibalas 401.
    if (!(error instanceof ApiError) || error.code !== 'UNAUTHORIZED') throw error;

    if (useSession.getState().accessToken === usedToken) {
      const result = await refreshSession();
      if (result === 'offline') throw networkError();
      if (result === 'expired') throw error;
    }
    return send<T>(path, options, useSession.getState().accessToken);
  }
}
