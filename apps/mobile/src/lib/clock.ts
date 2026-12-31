import { AppState } from 'react-native';

const MINUTE = 60_000;

/** Memberi tahu setiap menit dan saat aplikasi dibuka lagi, untuk tampilan yang bergantung pada jam. */
export function subscribeClock(onTick: () => void): () => void {
  const timer = setInterval(onTick, MINUTE);
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') onTick();
  });
  return () => {
    clearInterval(timer);
    app.remove();
  };
}
