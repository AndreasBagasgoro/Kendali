import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import { api } from '@/lib/api'
import { expired, offline, serve, tokenOf } from './server'

const open = (url: string) => {
  window.history.replaceState(null, '', url)
  render(<App />)
}
const here = () => window.location.pathname + window.location.search
const button = (name: string) => screen.findByRole('button', { name })
const heading = (name: string) => screen.findByRole('heading', { level: 1, name })

async function signIn(email = 'budi@x.com', password = 'password-lama') {
  await userEvent.type(await screen.findByLabelText('Email'), email)
  await userEvent.type(screen.getByLabelText('Password'), password)
  await userEvent.click(await button('Masuk'))
}

describe('masuk', () => {
  it('membuka ringkasan, dan token tidak disimpan di browser', async () => {
    const server = serve({ 'POST /auth/web/refresh': expired })
    open('/masuk')
    await signIn(' Budi@x.com ')
    expect(await heading('Ringkasan')).toBeInTheDocument()
    expect(here()).toBe('/')
    expect(await screen.findByText('Budi')).toBeInTheDocument()
    const [login] = server.sent('POST /auth/web/login')
    expect(login.body).toEqual({ email: 'budi@x.com', password: 'password-lama' })
    expect(login.headers.get('x-kendali-web')).toBe('1')
    expect(server.sent('GET /users/me')[0].headers.get('authorization')).toBe(`Bearer ${tokenOf('budi')}`)
    expect(localStorage.length + sessionStorage.length).toBe(0)
  })

  it('password salah: pesannya dibacakan dan email tetap terisi', async () => {
    serve({
      'POST /auth/web/refresh': expired,
      'POST /auth/web/login': { status: 401, code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' },
    })
    open('/masuk')
    await signIn()
    expect(await screen.findByRole('alert')).toHaveTextContent('Email atau password salah')
    expect(screen.getByLabelText('Email')).toHaveValue('budi@x.com')
    expect(here()).toBe('/masuk')
  })

  it('isian kosong dijelaskan tanpa menghubungi server', async () => {
    const server = serve({ 'POST /auth/web/refresh': expired })
    open('/masuk')
    await userEvent.click(await button('Masuk'))
    expect(screen.getByLabelText('Email')).toBeInvalid()
    expect(screen.getByLabelText('Email')).toHaveFocus()
    expect(screen.getByLabelText('Password')).toHaveAccessibleDescription('Password wajib diisi')
    expect(server.sent('POST /auth/web/login')).toEqual([])
  })

  it('tombol ditekan berkali-kali mengirim satu permintaan', async () => {
    let finish = () => {}
    const server = serve({
      'POST /auth/web/refresh': expired,
      'POST /auth/web/login': () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { accessToken: tokenOf('budi') } })
        }),
    })
    open('/masuk')
    await signIn()
    await userEvent.type(screen.getByLabelText('Password'), '{Enter}')
    await act(async () => finish())
    expect(await heading('Ringkasan')).toBeInTheDocument()
    expect(server.sent('POST /auth/web/login')).toHaveLength(1)
  })

  it('password bisa dilihat', async () => {
    serve({ 'POST /auth/web/refresh': expired })
    open('/masuk')
    const field = await screen.findByLabelText('Password')
    expect(field).toHaveAttribute('type', 'password')
    await userEvent.click(await button('Lihat password'))
    expect(field).toHaveAttribute('type', 'text')
  })

  it('yang sudah masuk tidak melihat halaman masuk', async () => {
    serve({})
    open('/masuk')
    expect(await heading('Ringkasan')).toBeInTheDocument()
  })
})

describe('membuka alamat langsung', () => {
  it('tetap masuk setelah dimuat ulang, dan alamatnya bertahan', async () => {
    serve({})
    open('/transaksi?jenis=expense')
    expect(await heading('Transaksi')).toBeInTheDocument()
    expect(here()).toBe('/transaksi?jenis=expense')
  })

  it('belum masuk: kembali ke halaman semula setelah masuk', async () => {
    serve({ 'POST /auth/web/refresh': expired })
    open('/transaksi?jenis=expense')
    await signIn()
    expect(await heading('Transaksi')).toBeInTheDocument()
    expect(here()).toBe('/transaksi?jenis=expense')
  })

  it.each(['//jahat.com', '/\\jahat.com', 'https://jahat.com', 'javascript:alert(1)'])(
    'tujuan %s diabaikan',
    async (target) => {
      serve({ 'POST /auth/web/refresh': expired })
      open(`/masuk?ke=${encodeURIComponent(target)}`)
      await signIn()
      expect(await heading('Ringkasan')).toBeInTheDocument()
      expect(here()).toBe('/')
    },
  )

  it('alamat yang tidak ada dijelaskan', async () => {
    serve({})
    open('/entah')
    expect(await heading('Halaman tidak ditemukan')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Ke ringkasan' }))
    expect(await heading('Ringkasan')).toBeInTheDocument()
  })
})

describe('server bermasalah', () => {
  it.each([
    ['tidak terjangkau', offline],
    ['gagal', { status: 500, code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server' }],
  ])('%s saat dibuka: tidak dianggap keluar, dan bisa dicoba lagi', async (_name, reply) => {
    const { routes } = serve({ 'POST /auth/web/refresh': reply })
    open('/transaksi')
    const retry = await button('Coba lagi')
    expect(here()).toBe('/transaksi')
    routes['POST /auth/web/refresh'] = { data: { accessToken: tokenOf('budi') } }
    await userEvent.click(retry)
    expect(await heading('Transaksi')).toBeInTheDocument()
  })
})

describe('sesi', () => {
  it('access token habis: beberapa permintaan berbagi satu pembaruan', async () => {
    const server = serve({
      'GET /accounts': ({ headers }) =>
        headers.get('authorization') === `Bearer ${tokenOf('budi', 2)}`
          ? { data: [] }
          : { status: 401, code: 'UNAUTHORIZED', message: 'Sesi habis' },
    })
    open('/')
    await heading('Ringkasan')
    server.routes['POST /auth/web/refresh'] = { data: { accessToken: tokenOf('budi', 2) } }
    expect(await Promise.all([api('/accounts'), api('/accounts'), api('/accounts')])).toEqual([[], [], []])
    // Satu saat halaman dibuka, satu untuk ketiganya.
    expect(server.sent('POST /auth/web/refresh')).toHaveLength(2)
    // Dikunci antar tab, supaya dua tab tidak menukar cookie yang sama.
    expect(navigator.locks.request).toHaveBeenCalledWith('kendali-sesi', expect.any(Function))
  })

  it('sesi berakhir saat dipakai: masuk lagi, lalu kembali ke halaman semula', async () => {
    const { routes } = serve({ 'GET /accounts': { status: 401, code: 'UNAUTHORIZED', message: 'Sesi habis' } })
    open('/transaksi?jenis=income')
    await heading('Transaksi')
    routes['POST /auth/web/refresh'] = expired
    await act(() => expect(api('/accounts')).rejects.toMatchObject({ code: 'UNAUTHORIZED' }))
    await signIn()
    expect(await heading('Transaksi')).toBeInTheDocument()
    expect(here()).toBe('/transaksi?jenis=income')
  })

  it('pembaruan gagal karena jaringan tidak mengeluarkan pengguna', async () => {
    const { routes } = serve({ 'GET /accounts': { status: 401, code: 'UNAUTHORIZED', message: 'Sesi habis' } })
    open('/')
    await heading('Ringkasan')
    routes['POST /auth/web/refresh'] = offline
    await act(() => expect(api('/accounts')).rejects.toMatchObject({ code: 'NETWORK_ERROR' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Ringkasan' })).toBeInTheDocument()
  })
})

describe('keluar', () => {
  it('menghapus data pengguna sebelumnya', async () => {
    const { routes } = serve({})
    open('/transaksi')
    await screen.findByText('Budi')
    await userEvent.click(await button('Keluar'))
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(here()).toBe('/masuk')

    routes['POST /auth/web/login'] = { data: { accessToken: tokenOf('ani') } }
    let finish = () => {}
    routes['GET /users/me'] = () =>
      new Promise((resolve) => {
        finish = () => resolve({ data: { userId: 'ani', name: 'Ani', email: 'ani@x.com', timezone: 'Asia/Jakarta' } })
      })
    await signIn('ani@x.com')
    expect(await heading('Ringkasan')).toBeInTheDocument()
    expect(screen.queryByText('Budi')).not.toBeInTheDocument()
    await act(async () => finish())
    expect(await screen.findByText('Ani')).toBeInTheDocument()
  })

  it('gagal keluar dijelaskan, karena cookienya masih ada', async () => {
    serve({ 'POST /auth/web/logout': offline })
    open('/')
    await userEvent.click(await button('Keluar'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Kamu belum keluar')
    expect(here()).toBe('/')
  })

  it('tab lain ikut keluar', async () => {
    serve({})
    open('/')
    await heading('Ringkasan')
    const otherTab = new BroadcastChannel('kendali-sesi')
    otherTab.postMessage('keluar')
    await waitFor(() => expect(here()).toBe('/masuk'))
    otherTab.close()
  })

  it('tab lain masuk sebagai orang lain: data lama tidak tercampur', async () => {
    const server = serve({})
    open('/')
    await screen.findByText('Budi')
    server.routes['GET /users/me'] = { data: { userId: 'ani', name: 'Ani', email: 'ani@x.com', timezone: 'Asia/Jakarta' } }
    server.routes['POST /auth/web/refresh'] = { data: { accessToken: tokenOf('ani') } }
    server.routes['GET /accounts'] = ({ headers }) =>
      headers.get('authorization') === `Bearer ${tokenOf('ani')}`
        ? { data: [] }
        : { status: 401, code: 'UNAUTHORIZED', message: 'Sesi habis' }
    await act(() => api('/accounts'))
    expect(await screen.findByText('Ani')).toBeInTheDocument()
    expect(screen.queryByText('Budi')).not.toBeInTheDocument()
  })
})

it('judul tab mengikuti halaman', async () => {
  serve({})
  open('/transaksi')
  await heading('Transaksi')
  expect(document.title).toBe('Transaksi | Kendali')
})
