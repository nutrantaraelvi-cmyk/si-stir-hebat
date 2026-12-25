import { Component, type ReactNode } from 'react'
import { reportClientError } from '../../lib/client-error-reporting'

type Props = {
  children: ReactNode
  /** Isi pengganti saat render gagal. Bawaan: layar penuh untuk kegagalan seluruh aplikasi. */
  fallback?: ReactNode
  /** Nilai yang berubah (misal path) memulihkan boundary yang gagal tanpa me-mount ulang isi yang sehat. */
  resetKey?: string
}

const appFallback = <main className="login"><h1>Halaman belum dapat ditampilkan</h1><p role="alert">Silakan muat ulang aplikasi. Jika masalah berlanjut, hubungi pengelola sekolah.</p><button className="button" onClick={() => window.location.assign('/')}>Muat ulang aplikasi</button></main>

export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidUpdate(previous: Props) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) this.setState({ failed: false })
  }
  componentDidCatch(error: unknown) { void reportClientError(error, 'boundary', window.location.href) }
  render() {
    return this.state.failed ? this.props.fallback ?? appFallback : this.props.children
  }
}
