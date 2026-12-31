import { create } from 'zustand';
import { config } from './config';
import { parseEnvelope } from './envelope';

// Server gratis tidur setelah 15 menit tanpa permintaan, lalu butuh sekitar satu menit untuk bangun.
// Permintaan yang mengubah data tidak boleh dikirim selama itu: aplikasi bisa berhenti menunggu,
// sedangkan server tetap memprosesnya. Karena itu server diperiksa dulu lewat /health.
const AWAKE_MS = 10 * 60_000;
const GIVE_UP_MS = 90_000;
const ATTEMPT_MS = 30_000;
const PAUSE_MS = 2_000;
const NOTICE_MS = 3_000;
/** Gagal secepat ini berarti ponsel tidak terhubung, bukan server yang lambat. */
const OFFLINE_MS = 5_000;

export type ServerState = 'awake' | 'asleep' | 'offline';

/** Bernilai `true` setelah menunggu cukup lama untuk perlu dijelaskan. */
export const useIsWaking = create<boolean>(() => false);

let lastAnswerAt = 0;
export const serverAnswered = () => {
  lastAnswerAt = Date.now();
};
export const serverFailed = () => {
  lastAnswerAt = 0;
};

function isAwake() {
  const idle = Date.now() - lastAnswerAt;
  return idle >= 0 && idle < AWAKE_MS;
}

/** `true` bila API menjawab, `false` bila yang menjawab server perantara. */
async function askHealth(waitMs: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), waitMs);
  try {
    const response = await fetch(`${config.apiUrl}/health`, { signal: controller.signal });
    return parseEnvelope(await response.text()) !== null;
  } finally {
    clearTimeout(timer);
  }
}

async function waitForServer(): Promise<ServerState> {
  const giveUpAt = Date.now() + GIVE_UP_MS;
  const timeLeft = () => giveUpAt - Date.now();
  const notice = setTimeout(() => useIsWaking.setState(true, true), NOTICE_MS);
  let isReachable = false;
  try {
    while (timeLeft() > 0) {
      const askedAt = Date.now();
      try {
        if (await askHealth(Math.min(ATTEMPT_MS, timeLeft()))) {
          serverAnswered();
          return 'awake';
        }
        isReachable = true;
      } catch {
        if (!isReachable && Date.now() - askedAt < OFFLINE_MS && timeLeft() > 0) return 'offline';
      }
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, Math.min(PAUSE_MS, timeLeft()))));
    }
    return 'asleep';
  } finally {
    clearTimeout(notice);
    useIsWaking.setState(false, true);
  }
}

let waiting: Promise<ServerState> | null = null;

/** Memastikan server sudah bangun. Panggilan yang bersamaan berbagi satu pemeriksaan. */
export async function wakeServer(): Promise<ServerState> {
  if (isAwake()) return 'awake';
  waiting ??= waitForServer().finally(() => {
    waiting = null;
  });
  return waiting;
}
