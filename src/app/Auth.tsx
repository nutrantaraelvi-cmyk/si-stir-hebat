import { Fragment, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Navigate } from 'react-router-dom'
import { cacheKueri } from '../lib/api/cache'
import { supabase } from '../lib/supabase'
import { AuthContext, useAuth } from '../components/auth/auth-context'
import { TwoFactorGate } from '../features/two-factor/TwoFactorGate'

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
      changed = true
      // Isi cache milik satu akun pada satu tingkat sesi: akun lain, keluar, atau naik lewat 2FA mulai dari kosong.
      if (next?.user.id !== account || event === 'MFA_CHALLENGE_VERIFIED') cacheKueri.kosongkan()
      account = next?.user.id
      if (active) { setSession(next); setError(''); setLoading(false) }
    })
    void client.auth.getSession().then(({ data, error: failure }) => {
      if (!active || changed) return
      setSession(data.session)
      setError(failure ? 'Sesi tidak dapat dimuat. Silakan muat ulang halaman.' : '')
      setLoading(false)
    }).catch(() => {
      if (active && !changed) { setError('Sesi tidak dapat dimuat. Silakan muat ulang halaman.'); setLoading(false) }
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])
  return <AuthContext.Provider value={{ session, loading, error }}>{children}</AuthContext.Provider>
}

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading, error } = useAuth()
  if (loading) return <section className="login" role="status">Memuat sesi…</section>
  if (error) return <section className="login" role="alert">{error}</section>
  if (!session) return <Navigate to="/login" replace />
  const page = <Fragment key={session.user.id}>{children}</Fragment>
  // Key per akun, bukan per token: token diperbarui otomatis tiap jam, dan
  // remount di sana akan menghapus isian formulir yang belum disimpan.
  return supabase ? <TwoFactorGate key={session.user.id} client={supabase} token={session.access_token}>{page}</TwoFactorGate> : page
}
