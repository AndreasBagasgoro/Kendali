import { type InputHTMLAttributes, useId, useState } from 'react'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  error?: string
}

export function TextField({ label, error, type, ...input }: TextFieldProps) {
  const id = useId()
  const [isHidden, setHidden] = useState(true)
  const isPassword = type === 'password'

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && !isHidden ? 'text' : type}
          aria-invalid={error !== undefined}
          aria-describedby={error && `${id}-error`}
          className={`min-h-12 w-full rounded-2xl border bg-white px-4 placeholder:text-ink-soft aria-invalid:border-danger ${isPassword ? 'pr-24' : ''} border-line`}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={isHidden ? 'Lihat password' : 'Sembunyikan password'}
            onClick={() => setHidden(!isHidden)}
            className="absolute inset-y-0.5 right-1 cursor-pointer rounded-2xl px-4 text-sm font-semibold text-link"
          >
            {isHidden ? 'Lihat' : 'Tutup'}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
