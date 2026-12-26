import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../components/auth/auth-context'
import { supabase } from '../lib/supabase'
import { ClosingSession, useIdleExpired } from './idle-expired'
import { recordAuthEvent } from '../lib/session-security'

export function ActiveSessionNotice({ destination }: { destination: 'login' | 'daftar' }) {
  const { session } = useAuth()
  const expired = useIdleExpired()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function switchAccount() {
    if (busy) return
    const client = supabase
    if (!client) { setError('Konfigurasi Supabase belum tersedia.'); return }
    setBusy(true)
    setError('')
    try {
      await recordAuthEvent(client, 'logout')
      const { error: failure } = await client.auth.signOut({ scope: 'local' })
      if (failure) setError('Belum berhasil keluar. Silakan coba lagi.')
    } catch { setError('Koneksi bermasalah. Silakan coba lagi.') }
    finally { setBusy(false) }
  }

  if (expired) return <ClosingSession />
  return <section className="login active-session-notice" aria-labelledby="active-session-title">
    <h1 id="active-session-title">Sesi akun masih aktif</h1>
    <p><strong>{session?.user.email}</strong> masih masuk di perangkat ini.</p>
    <p>Keluar dulu untuk memakai akun lain. Peran layanan mengikuti profil akun sekolah, bukan pilihan tampilan di halaman masuk.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="button" type="button" disabled={busy} onClick={() => void switchAccount()}>{busy ? 'Sedang keluar…' : `Keluar dan ${destination === 'login' ? 'masuk' : 'daftar'} dengan akun lain`}</button>
    <p><Link to="/dashboard">Kembali ke dashboard akun ini</Link></p>
  </section>
}
