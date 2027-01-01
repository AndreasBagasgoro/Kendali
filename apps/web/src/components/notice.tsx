import { Button } from './button'

/** Pesan kesalahan yang dibacakan pembaca layar begitu muncul. */
export function ErrorMessage({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm font-semibold text-danger">
      {message}
    </p>
  )
}

/** Isi halaman tidak bisa dimuat. */
export function LoadError({ message, isRetrying, onRetry }: { message: string; isRetrying: boolean; onRetry: () => void }) {
  return (
    <div className="grid justify-items-center gap-4 py-16 text-center">
      <p role="alert">{message}</p>
      <Button variant="secondary" isBusy={isRetrying} onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  )
}

export function Loading() {
  return (
    <p role="status" className="py-16 text-center text-ink-soft">
      Memuat…
    </p>
  )
}
