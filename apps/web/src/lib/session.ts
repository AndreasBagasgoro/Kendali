import { useSyncExternalStore } from 'react'
import { queryClient } from './query-client'

/** Access token hanya ada di sini, di memori. Refresh token ada di cookie yang tidak bisa dibaca JavaScript. */
type Session =
  | { status: 'loading' | 'offline' }
  /** `shouldReturn`: sesinya habis sendiri, jadi setelah masuk pengguna kembali ke halaman semula. */
  | { status: 'signedOut'; shouldReturn: boolean }
  | { status: 'signedIn'; accessToken: string; userId: string }

let session: Session = { status: 'loading' }
const listeners = new Set<() => void>()

function set(next: Session) {
  session = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const getSession = () => session
export const useSession = () => useSyncExternalStore(subscribe, getSession)

const ownerOf = (accessToken: string): string => JSON.parse(atob(accessToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub

export function signIn(accessToken: string) {
  const userId = ownerOf(accessToken)
  // Tab lain bisa masuk sebagai orang lain dengan cookie yang sama.
  if (session.status !== 'signedIn' || session.userId !== userId) queryClient.clear()
  set({ status: 'signedIn', accessToken, userId })
}

export function signOut({ shouldReturn }: { shouldReturn: boolean }) {
  queryClient.clear()
  set({ status: 'signedOut', shouldReturn })
}

export const markOffline = () => set({ status: 'offline' })

const tabs = new BroadcastChannel('kendali-sesi')
tabs.onmessage = () => signOut({ shouldReturn: false })
/** Keluar di satu tab berarti keluar di semua tab. */
export const signOutOtherTabs = () => tabs.postMessage('keluar')

/** Hanya untuk tes. */
export const resetSession = () => set({ status: 'loading' })
