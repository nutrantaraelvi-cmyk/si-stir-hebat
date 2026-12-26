import { useSyncExternalStore } from 'react'
import { isIdleExpired, onIdleCheck } from '../lib/session-security'

const expiredNow = () => isIdleExpired()

/** True begitu batas tanpa aktivitas lewat, walau proses keluar di server belum selesai. */
export const useIdleExpired = () => useSyncExternalStore(onIdleCheck, expiredNow)

/** Pengganti isi halaman selama IdleSessionGuard mengeluarkan akun. */
export function ClosingSession() {
  return <section className="login" role="status">Sesi berakhir karena tidak ada aktivitas. Menutup akun…</section>
}
