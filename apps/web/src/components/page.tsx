import { type ReactNode, useEffect } from 'react'

/** Judul halaman, yang juga menjadi judul tab. */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} | Kendali`
  }, [title])
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      {children}
    </>
  )
}
