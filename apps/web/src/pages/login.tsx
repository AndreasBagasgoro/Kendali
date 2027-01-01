import { loginSchema } from '@kendali/shared-schema'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import { Button } from '@/components/button'
import { Logo } from '@/components/logo'
import { ErrorMessage } from '@/components/notice'
import { TextField } from '@/components/text-field'
import { login } from '@/lib/api'
import { messageOf } from '@/lib/api-error'
import { useSession } from '@/lib/session'
import { type FieldErrors, validate } from '@/lib/validate'

/** Hanya alamat di dalam aplikasi ini; `//situs.com` dan `/\situs.com` dibaca browser sebagai situs lain. */
const safeTarget = (target: string | null): string => (target && /^\/(?![/\\])/.test(target) ? target : '/')

export function Login() {
  const session = useSession()
  const [params] = useSearchParams()
  const [errors, setErrors] = useState<FieldErrors>({})
  const [isBusy, setBusy] = useState(false)
  // State baru terbaca setelah halaman digambar ulang; ref mencegah kiriman ganda sebelum itu.
  const isSending = useRef(false)

  useEffect(() => {
    document.title = 'Masuk | Kendali'
  }, [])

  if (session.status === 'signedIn') return <Navigate to={safeTarget(params.get('ke'))} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSending.current) return
    const form = event.currentTarget
    const { data, errors: invalid } = validate(loginSchema, Object.fromEntries(new FormData(form)))
    setErrors(invalid ?? {})
    if (!data) {
      const first = form.elements.namedItem(Object.keys(invalid!)[0])
      if (first instanceof HTMLElement) first.focus()
      return
    }

    isSending.current = true
    setBusy(true)
    try {
      await login(data)
    } catch (error) {
      setErrors({ form: messageOf(error) })
    } finally {
      isSending.current = false
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh content-center justify-items-center gap-8 bg-night px-4 py-10">
      <Logo className="h-10" />
      <form
        noValidate
        onSubmit={submit}
        className="grid w-full max-w-md gap-5 rounded-3xl bg-page p-6 [&_:focus-visible]:outline-link sm:p-8"
      >
        <h1 className="text-2xl font-bold">Masuk</h1>
        {errors.form && <ErrorMessage message={errors.form} />}
        <TextField label="Email" name="email" type="email" autoComplete="username" error={errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <Button type="submit" isBusy={isBusy}>
          Masuk
        </Button>
        <p className="text-sm text-ink-soft">Pakai akun yang sama dengan aplikasi Kendali di ponselmu.</p>
      </form>
    </main>
  )
}
