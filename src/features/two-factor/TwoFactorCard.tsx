import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Smartphone } from 'lucide-react'
import './two-factor.css'
import { CODE_PATTERN, friendlyMfaError, listVerifiedTotp, normalizeCode, removeFactor, startEnrollment, verifyCode, type Enrollment, type TotpFactor } from './api'

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; factor: TotpFactor | null }

export function TwoFactorCard({ client }: { client: SupabaseClient }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  async function refresh() {
    try {
      const factors = await listVerifiedTotp(client)
      setLoad({ state: 'ready', factor: factors[0] ?? null })
    } catch { setLoad({ state: 'error' }) }
  }

  useEffect(() => {
    let active = true
    listVerifiedTotp(client).then(
      factors => { if (active) setLoad({ state: 'ready', factor: factors[0] ?? null }) },
      () => { if (active) setLoad({ state: 'error' }) },
    )
    return () => { active = false }
  }, [client])

  async function run(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try { await task() } catch (failure) { setError(friendlyMfaError(failure)) } finally { setBusy(false) }
  }

  const begin = () => run(async () => { setCode(''); setEnrollment(await startEnrollment(client)) })

  const confirm = (event: FormEvent) => {
    event.preventDefault()
    if (!enrollment) return
    if (!CODE_PATTERN.test(code)) { setError('Masukkan 6 angka dari aplikasi autentikator.'); return }
    void run(async () => {
      await verifyCode(client, enrollment.factorId, code)
      setEnrollment(null)
      setCode('')
      setNotice('Verifikasi dua langkah aktif. Saat masuk berikutnya, siapkan aplikasi autentikator.')
      await refresh()
    })
  }

  const cancel = () => run(async () => {
    const pending = enrollment
    setEnrollment(null)
    setCode('')
    if (pending) await removeFactor(client, pending.factorId)
  })

  const remove = (factorId: string) => run(async () => {
    await removeFactor(client, factorId)
    setConfirmRemove(false)
    setNotice('Verifikasi dua langkah dimatikan. Akun kembali masuk hanya dengan kata sandi.')
    await refresh()
  })

  const active = load.state === 'ready' && load.factor
  return (
    <section className="two-factor" aria-labelledby="two-factor-title">
      <h3 id="two-factor-title"><Smartphone aria-hidden="true" /> Verifikasi dua langkah</h3>
      {load.state === 'loading' && <p className="help" role="status">Memeriksa status…</p>}
      {load.state === 'error' && <p className="error" role="alert">Status verifikasi dua langkah belum dapat dimuat. <button className="text-button" type="button" onClick={() => { setLoad({ state: 'loading' }); void refresh() }}>Coba lagi</button></p>}

      {load.state === 'ready' && !enrollment && (active ? <>
        <p className="two-factor-status two-factor-on">Aktif sejak {new Date(load.factor!.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        {confirmRemove ? <div className="two-factor-confirm" role="group" aria-label="Konfirmasi mematikan verifikasi dua langkah">
          <p>Matikan verifikasi dua langkah? Akun jadi lebih mudah dibobol bila kata sandi bocor.</p>
          <button className="button" type="button" disabled={busy} onClick={() => void remove(load.factor!.id)}>{busy ? 'Memproses…' : 'Ya, matikan'}</button>
          <button className="text-button" type="button" disabled={busy} onClick={() => setConfirmRemove(false)}>Batal</button>
        </div> : <button className="text-button" type="button" onClick={() => setConfirmRemove(true)}>Matikan verifikasi dua langkah</button>}
      </> : <>
        <p className="help">Tambahkan kode 6 angka dari aplikasi autentikator (misalnya Google Authenticator atau Microsoft Authenticator) setiap kali masuk. Sangat disarankan untuk akun guru, kepala sekolah, dan administrator.</p>
        <button className="button" type="button" disabled={busy} onClick={() => void begin()}>{busy ? 'Menyiapkan…' : 'Aktifkan verifikasi dua langkah'}</button>
      </>)}

      {enrollment && <form className="two-factor-enroll" onSubmit={confirm}>
        <ol>
          <li>Buka aplikasi autentikator, lalu pindai kode QR ini.</li>
          <li>Masukkan 6 angka yang muncul di aplikasi.</li>
        </ol>
        <img className="two-factor-qr" src={enrollment.qrCode} alt="Kode QR untuk aplikasi autentikator" width={180} height={180} />
        <details>
          <summary>Tidak bisa memindai? Ketik kode ini</summary>
          <code className="two-factor-secret">{enrollment.secret}</code>
        </details>
        <label htmlFor="two-factor-enroll-code">Kode 6 angka</label>
        <input id="two-factor-enroll-code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} disabled={busy} onChange={event => setCode(normalizeCode(event.target.value))} />
        <button className="button" type="submit" disabled={busy}>{busy ? 'Memeriksa…' : 'Konfirmasi dan aktifkan'}</button>
        <button className="text-button" type="button" disabled={busy} onClick={() => void cancel()}>Batal</button>
      </form>}

      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="status" role="status">{notice}</p>}
    </section>
  )
}
