import { Link } from 'react-router'
import { Page } from '@/components/page'

export function NotFound() {
  return (
    <Page title="Halaman tidak ditemukan">
      <p>
        Alamat ini tidak ada.{' '}
        <Link to="/" className="font-semibold text-link underline">
          Ke ringkasan
        </Link>
      </p>
    </Page>
  )
}
