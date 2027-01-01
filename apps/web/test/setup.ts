import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { queryClient } from '@/lib/query-client'
import { resetSession } from '@/lib/session'

beforeEach(() => {
  // jsdom belum punya Web Locks; di sini cukup menjalankan tugasnya langsung.
  vi.stubGlobal('navigator', Object.assign(navigator, {
    locks: { request: vi.fn((_name: string, run: () => Promise<unknown>) => run()) },
  }))
})

afterEach(() => {
  cleanup()
  queryClient.clear()
  resetSession()
  vi.unstubAllGlobals()
})
