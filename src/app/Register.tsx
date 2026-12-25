import { useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../components/auth/auth-context'
import { Captcha, captchaEnabled, type CaptchaHandle } from '../components/auth/Captcha'
import { signupMetadata } from '../lib/legal'
import { ActiveSessionNotice } from './ActiveSessionNotice'
import '../styles/app/Account.css'
import { initialRole, loginRoles, RolePicker } from './login-roles'
import { SCHOOL } from '../config/school'

function registrationErrorMessage(message: string) {
  const normalized = message.toLowerCase()
  if (normalized.includes('signup is disabled') || normalized.includes('signups not allowed')) return 'Pendaftaran akun sedang dinonaktifkan pada layanan sekolah. Hubungi administrator.'
  if (normalized.includes('already registered') || normalized.includes('user already exists')) return 'Email ini sudah terdaftar. Coba masuk atau gunakan fitur lupa kata sandi.'
  if (normalized.includes('rate limit') || normalized.includes('too many requests')) return 'Terlalu banyak permintaan pendaftaran. Tunggu sebentar sebelum mencoba lagi.'
  if (normalized.includes('password')) return 'Kata sandi belum memenuhi ketentuan. Gunakan minimal 8 karakter.'
  if (normalized.includes('invalid email')) return 'Format email belum benar. Periksa kembali alamat email.'
  return 'Pendaftaran belum berhasil. Periksa koneksi dan data yang diisi, lalu coba lagi.'
}

export function Register() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { session, loading } = useAuth()
  const [selectedRole, setSelectedRole] = useState(() => initialRole(searchParams.get('ruang'), 'parent'))
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [consent, setConsent] = useState(false)
  const captcha = useRef<CaptchaHandle>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const client = supabase
    const name = fullName.trim()
    if (!client) { setError('Konfigurasi Supabase belum tersedia.'); return }
    if (Array.from(name).length < 2 || Array.from(name).length > 120) { setError('Nama harus terdiri dari 2 sampai 120 karakter.'); return }
    if (password.length < 8) { setError('Kata sandi minimal 8 karakter.'); return }
    if (!consent) { setError('Setujui Kebijakan Privasi dan Syarat Penggunaan terlebih dahulu.'); return }
    if (captchaEnabled && !captchaToken) { setError('Selesaikan pemeriksaan keamanan terlebih dahulu.'); return }

    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { data, error: failure } = await client.auth.signUp({
        email: email.trim(), password,
        options: { data: signupMetadata(name, selectedRole), emailRedirectTo: `${window.location.origin}/login`, ...(captchaEnabled ? { captchaToken } : {}) },
      })
      if (failure) setError(registrationErrorMessage(failure.message))
      else if (data.session) setMessage('Akun berhasil dibuat dan menunggu verifikasi administrator sekolah sebelum layanan dibuka.')
      else setMessage('Pendaftaran diterima. Periksa email untuk verifikasi. Akun tetap menunggu verifikasi administrator sekolah sebelum layanan dibuka.')
      setPassword('')
    } catch { setError('Koneksi bermasalah. Silakan coba lagi.') }
    finally { setBusy(false); captcha.current?.reset() }
  }

  if (loading) return <section className="login" role="status">Memuat sesi…</section>
  if (session) return <ActiveSessionNotice destination="daftar" />
  return <section className="login login-page" aria-labelledby="register-title">
    <div className="login-intro">
      <p className="login-kicker">{SCHOOL.name}</p>
      <h1 id="register-title">Buat akun {SCHOOL.appName}</h1>
      <p>Daftar satu kali. Sekolah akan memeriksa identitas dan menghubungkan akun dengan data yang sesuai.</p>
      <p className="login-role-note">Pilih peran yang sesuai. Sekolah akan memeriksa identitas dan menetapkan akses sebelum layanan dibuka.</p>
    </div>
    <div className="login-panel">
      <RolePicker legend="Daftar sebagai" ariaLabel="Pilih peran pendaftaran" selected={selectedRole} onSelect={id => { setSelectedRole(id); setConsent(false); setSearchParams({ ruang: id }, { replace: true }) }} />
      <h2>Daftar sebagai {loginRoles.find(role => role.id === selectedRole)?.label}</h2>
      <form onSubmit={submit}>
        <label htmlFor="register-name">Nama lengkap</label>
        <input id="register-name" autoComplete="name" minLength={2} maxLength={120} required value={fullName} onChange={event => setFullName(event.target.value)} disabled={busy} />
        <label htmlFor="register-email">Email</label>
        <input id="register-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
        <label htmlFor="register-password">Kata sandi</label>
        <input id="register-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
        <div className="register-consent">
          <input id="register-consent" type="checkbox" required checked={consent} onChange={event => setConsent(event.target.checked)} disabled={busy} />
          <label htmlFor="register-consent">{selectedRole === 'student'
            ? <>Saya dan orang tua/wali saya sudah membaca serta menyetujui <Link to="/privasi" target="_blank">Kebijakan Privasi</Link> dan <Link to="/syarat" target="_blank">Syarat Penggunaan</Link>. Orang tua/wali mengizinkan pendaftaran ini.</>
            : <>Saya sudah membaca dan menyetujui <Link to="/privasi" target="_blank">Kebijakan Privasi</Link> dan <Link to="/syarat" target="_blank">Syarat Penggunaan</Link>.{selectedRole === 'parent' ? ' Saya menyetujui pemrosesan data anak saya oleh sekolah sesuai kebijakan tersebut.' : ''}</>}</label>
        </div>
        <Captcha ref={captcha} action="signup" onToken={setCaptchaToken} />
        {error && <p className="error" role="alert">{error}</p>}
        {message && <p className="help" role="status">{message}</p>}
        <button className="button" type="submit" disabled={busy}>{busy ? 'Mendaftarkan…' : 'Buat akun'}</button>
      </form>
      <p>Sudah punya akun? <Link to={`/login?ruang=${selectedRole}`}>Masuk sebagai {loginRoles.find(role => role.id === selectedRole)?.label}</Link></p>
      <Link to="/">Kembali ke beranda</Link>
    </div>
  </section>
}
