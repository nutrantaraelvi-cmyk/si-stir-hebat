import { Fragment, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Navigate } from 'react-router-dom'
import { cacheKueri } from '../lib/api/cache'
import { clearActivity } from '../lib/session-security'
import { supabase } from '../lib/supabase'
import { AuthContext, useAuth } from '../components/auth/auth-context'
import { TwoFactorGate } from '../features/two-factor/TwoFactorGate'
import { ClosingSession, useIdleExpired } from './idle-expired'

// Token akses berlaku satu jam. Setelah itu pustaka login mencoba memperbaruinya sampai sekitar 25 detik.
const SESSION_WAIT_MS = 8_000
const SESSION_UNCHECKED = 'Server belum bisa dihubungi, jadi sesi Anda belum bisa diperiksa. Halaman ini mencoba lagi sendiri setelah tersambung.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    const client = supabase
    if (!client) {
      setSession(null)
      setError('Konfigurasi Supabase belum tersedia. Sesi tidak dapat dimuat.')
      setLoading(false)
      return
    }

    let active = true
    let changed = false
    let account: string | undefined
    const { data: { subscription } } = client.auth.onAuthStateChange((event, next) => {
      // Sesi awal kosong berarti belum masuk, atau sesi tersimpan gagal diperbarui. getSession di bawah membedakannya.
      if (event === 'INITIAL_SESSION' && !next) return
      changed = true
      // Isi cache milik satu akun pada satu tingkat sesi: akun lain, keluar, atau naik lewat 2FA mulai dari kosong.
      if (next?.user.id !== account || event === 'MFA_CHALLENGE_VERIFIED') cacheKueri.kosongkan()
      account = next?.user.id
      if (event === 'SIGNED_OUT') clearActivity()
      if (active) { setSession(next); setError(''); setLoading(false) }
    })
    const waiting = window.setTimeout(() => {
      if (active && !changed) { setError(SESSION_UNCHECKED); setLoading(false) }
    }, SESSION_WAIT_MS)
    void client.auth.getSession().then(({ data, error: failure }) => {
      if (!active || changed) return
      setSession(data.session)
      setError(failure ? SESSION_UNCHECKED : '')
      setLoading(false)
    }).catch(() => {
      if (active && !changed) { setError('Sesi tidak dapat dimuat. Silakan muat ulang halaman.'); setLoading(false) }
    }).finally(() => window.clearTimeout(waiting))
    return () => { active = false; window.clearTimeout(waiting); subscription.unsubscribe() }
  }, [])
  return <AuthContext.Provider value={{ session, loading, error }}>{children}</AuthContext.Provider>
}

/** Halaman ditahan, bukan dialihkan ke login: sesi pengguna masih tersimpan di perangkat. */
function SessionUnavailable({ message }: { message: string }) {
  useEffect(() => {
    const retry = () => window.location.reload()
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [])
  const [leaving, setLeaving] = useState(false)
  // Perangkat bersama: akun harus bisa dilepas walau server tidak terjangkau. Setelah lepas, AuthProvider membuka halaman masuk.
  const leave = async (client: NonNullable<typeof supabase>) => {
    setLeaving(true)
    try { await client.auth.signOut({ scope: 'local' }) } catch { /* tombolnya aktif lagi */ }
    setLeaving(false)
  }
  return <section className="login">
    <p role="alert">{message}</p>
    <button className="button" type="button" onClick={() => window.location.reload()}>Coba lagi</button>
    {supabase && <button className="text-button" type="button" disabled={leaving} onClick={() => void leave(supabase!)}>{leaving ? 'Sedang keluar…' : 'Keluar'}</button>}
  </section>
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading, error } = useAuth()
  const expired = useIdleExpired()
  if (loading) return <section className="login" role="status">Memuat sesi…</section>
  if (error) return <SessionUnavailable message={error} />
  if (!session) return <Navigate to="/login" replace />
  if (expired) return <ClosingSession />
  const page = <Fragment key={session.user.id}>{children}</Fragment>
  // Key per akun, bukan per token: token diperbarui otomatis tiap jam, dan
  // remount di sana akan menghapus isian formulir yang belum disimpan.
  return supabase ? <TwoFactorGate key={session.user.id} client={supabase} token={session.access_token}>{page}</TwoFactorGate> : page
}
