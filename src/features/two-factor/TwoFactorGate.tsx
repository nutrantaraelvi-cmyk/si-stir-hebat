import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import './two-factor.css'
import { CODE_PATTERN, friendlyMfaError, listVerifiedTotp, needsSecondStep, normalizeCode, verifyCode } from './api'
import { SCHOOL } from '../../config/school'

type Check = 'checking' | 'required' | 'passed'

// Menahan halaman terlindungi sampai akun yang mengaktifkan 2FA memasukkan kode.
// Memeriksa ulang setiap kali token berganti (misalnya sesi naik ke aal2) tanpa
// remount, sehingga perpanjangan token otomatis tidak menghapus isi halaman.
// Ini lapisan tampilan: data sekolah tetap dijaga RLS di database.
export function TwoFactorGate({ client, token, children }: { client: SupabaseClient; token: string; children: ReactNode }) {
  const [check, setCheck] = useState<Check>('checking')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    needsSecondStep(client).then(
      required => { if (active) setCheck(required ? 'required' : 'passed') },
      // Gagal membaca tingkat sesi: jangan buka halaman, minta kode.
      () => { if (active) setCheck('required') },
    )
    return () => { active = false }
  }, [client, token])

  if (check === 'checking') return <section className="login" role="status">Memeriksa keamanan sesi…</section>
  if (check === 'passed') return <>{children}</>

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!CODE_PATTERN.test(code)) { setError('Masukkan 6 angka dari aplikasi autentikator.'); return }
    setBusy(true)
    setError('')
    try {
      const [factor] = await listVerifiedTotp(client)
      if (!factor) { setCheck('passed'); return }
      await verifyCode(client, factor.id, code)
      // Sesi aal2 baru memicu onAuthStateChange; gate dirender ulang dengan key baru.
    } catch (failure) {
      setError(friendlyMfaError(failure))
      setCode('')
    } finally { setBusy(false) }
  }

  return <section className="login two-factor-gate" aria-labelledby="two-factor-gate-title">
    <h1 id="two-factor-gate-title">Verifikasi dua langkah</h1>
    <p>Akun ini dilindungi verifikasi dua langkah. Buka aplikasi autentikator dan masukkan kode 6 angka untuk {SCHOOL.appName}.</p>
    <form onSubmit={event => void submit(event)}>
      <label htmlFor="two-factor-code">Kode 6 angka</label>
      <input id="two-factor-code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus value={code} disabled={busy} onChange={event => setCode(normalizeCode(event.target.value))} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? 'Memeriksa…' : 'Verifikasi'}</button>
    </form>
    <p className="help">Kehilangan HP atau aplikasi autentikator? Hubungi administrator sekolah untuk mengatur ulang verifikasi dua langkah.</p>
    <button className="text-button" type="button" disabled={busy} onClick={() => void client.auth.signOut({ scope: 'local' })}>Keluar</button>
  </section>
}
