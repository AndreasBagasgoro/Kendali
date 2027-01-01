import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { createBrowserRouter, Navigate, useLocation } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from '@/components/layout'
import { LoadError, Loading } from '@/components/notice'
import { restoreSession } from '@/lib/api'
import { queryClient } from '@/lib/query-client'
import { useSession } from '@/lib/session'
import { Login } from '@/pages/login'
import { NotFound } from '@/pages/not-found'
import { Overview } from '@/pages/overview'
import { Transactions } from '@/pages/transactions'

/** Halaman di dalamnya hanya untuk yang sudah masuk. */
function SignedInOnly() {
  const session = useSession()
  const { pathname, search } = useLocation()
  if (session.status !== 'signedIn') {
    const target = session.status === 'signedOut' && session.shouldReturn ? pathname + search : '/'
    return <Navigate to={target === '/' ? '/masuk' : `/masuk?ke=${encodeURIComponent(target)}`} replace />
  }
  // Pengguna lain berarti halaman baru, supaya tidak ada isian atau pilihan yang terbawa.
  return <Layout key={session.userId} />
}

const createRouter = () =>
  createBrowserRouter([
    { path: '/masuk', Component: Login },
    {
      Component: SignedInOnly,
      children: [
        { path: '/', Component: Overview },
        { path: '/transaksi', Component: Transactions },
        { path: '*', Component: NotFound },
      ],
    },
  ])

function Pages() {
  const { status } = useSession()
  const [router] = useState(createRouter)
  const [isRetrying, setRetrying] = useState(false)

  useEffect(() => {
    void restoreSession()
  }, [])

  async function retry() {
    setRetrying(true)
    await restoreSession()
    setRetrying(false)
  }

  if (status === 'loading') return <Loading />
  if (status === 'offline') {
    return (
      <LoadError
        message="Tidak bisa terhubung ke server. Periksa koneksi internetmu."
        isRetrying={isRetrying}
        onRetry={retry}
      />
    )
  }
  return <RouterProvider router={router} />
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Pages />
    </QueryClientProvider>
  )
}
