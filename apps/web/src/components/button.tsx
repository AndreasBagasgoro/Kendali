import type { ButtonHTMLAttributes } from 'react'

const variants = {
  primary: 'bg-action text-white',
  secondary: 'border border-line bg-white/70 text-ink hover:bg-white',
  /** Di atas latar biru. */
  quiet: 'text-on-blue hover:bg-white/10',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants
  /** Menunggu server: tombol tidak bisa ditekan lagi, tetapi fokusnya tidak hilang. */
  isBusy?: boolean
}

export function Button({ variant = 'primary', isBusy = false, className = '', type = 'button', onClick, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      aria-disabled={isBusy || undefined}
      aria-busy={isBusy || undefined}
      onClick={isBusy ? undefined : onClick}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-5 py-2 font-semibold active:opacity-80 aria-busy:cursor-progress aria-busy:opacity-60 ${variants[variant]} ${className}`}
      {...rest}
    />
  )
}
