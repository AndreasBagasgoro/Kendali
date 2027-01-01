import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import { logout } from '@/lib/api'
import { useProfile } from '@/lib/queries'
import { Button } from './button'
import { Logo } from './logo'
import { ErrorMessage } from './notice'

const links = [
  { to: '/', label: 'Ringkasan' },
  { to: '/transaksi', label: 'Transaksi' },
]

/** Kerangka semua halaman setelah masuk. */
export function Layout() {
  const { data: profile } = useProfile()
  const [isLeaving, setLeaving] = useState(false)
  const [hasFailed, setFailed] = useState(false)

  async function leave() {
    setLeaving(true)
    setFailed(false)
    try {
      await logout()
    } catch {
      setFailed(true)
      setLeaving(false)
    }
  }

  return (
    <>
      <header className="bg-night text-on-blue">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-8">
          <Logo className="h-7" />
          <nav aria-label="Utama" className="flex gap-1">
            {links.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className="inline-flex min-h-11 items-center rounded-full px-4 font-semibold text-on-blue-soft hover:text-white aria-[current=page]:bg-white/15 aria-[current=page]:text-white"
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="truncate text-on-blue-soft">{profile?.name}</span>
            <Button variant="quiet" isBusy={isLeaving} onClick={leave}>
              Keluar
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-8">
        {hasFailed && <ErrorMessage message="Kamu belum keluar karena server tidak bisa dihubungi. Coba lagi." />}
        <Outlet />
      </main>
    </>
  )
}
