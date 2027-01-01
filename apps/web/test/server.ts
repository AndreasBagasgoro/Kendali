import { vi } from 'vitest'

interface Call {
  route: string
  headers: Headers
  body: unknown
}
interface Reply {
  status?: number
  data?: unknown
  code?: string
  message?: string
}
type Handler = Reply | ((call: Call) => Reply | Promise<Reply>)

/** Access token dengan bentuk JWT; hanya pemiliknya yang dibaca aplikasi. */
export const tokenOf = (userId: string, version = 1) => `x.${btoa(JSON.stringify({ sub: userId, version }))}.x`

export const expired: Reply = { status: 401, code: 'TOKEN_EXPIRED', message: 'Sesi habis' }
export const offline = () => Promise.reject(new TypeError('Failed to fetch'))

/** Pengganti API. `routes` boleh diubah di tengah tes. */
export function serve(routes: Record<string, Handler>) {
  const calls: Call[] = []
  const handlers: Record<string, Handler> = {
    'POST /auth/web/login': {
      data: { user: { userId: 'budi', name: 'Budi', email: 'budi@x.com' }, accessToken: tokenOf('budi') },
    },
    'POST /auth/web/refresh': { data: { accessToken: tokenOf('budi') } },
    'POST /auth/web/logout': { data: { message: 'Logout berhasil' } },
    'GET /users/me': { data: { userId: 'budi', name: 'Budi', email: 'budi@x.com', timezone: 'Asia/Jakarta' } },
    ...routes,
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/v1', '').split('?')[0]
    const call: Call = {
      route: `${init.method ?? 'GET'} ${path}`,
      headers: new Headers(init.headers),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    }
    calls.push(call)
    const handler = handlers[call.route]
    if (!handler) throw new Error(`Tidak ada balasan untuk ${call.route}`)
    const { status = 200, data, code, message } = typeof handler === 'function' ? await handler(call) : handler
    return new Response(JSON.stringify(code ? { success: false, error: { code, message } } : { success: true, data }), { status })
  })
  return { routes: handlers, calls, sent: (route: string) => calls.filter((call) => call.route === route) }
}
