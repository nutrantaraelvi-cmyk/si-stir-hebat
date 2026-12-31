import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { ErrorBoundary } from './ErrorBoundary'

// Dirender di dalam <main>, jadi memakai <section>. React.lazy menyimpan unduhan yang
// gagal, sehingga pemulihannya harus memuat ulang dokumen, bukan hanya mereset state.
const pageFallback = <section className="login"><h1>Halaman ini belum dapat ditampilkan</h1><p role="alert">Periksa koneksi internet, lalu muat ulang halaman. Menu lain tetap dapat dibuka. Jika masalah berlanjut, hubungi pengelola sekolah.</p><button type="button" className="button" onClick={() => window.location.reload()}>Muat ulang halaman</button></section>

/** Membatasi kegagalan render pada satu halaman: navigasi tetap hidup, dan pindah halaman memulihkannya. */
export function PageErrorBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname} fallback={pageFallback}>{children}</ErrorBoundary>
}
