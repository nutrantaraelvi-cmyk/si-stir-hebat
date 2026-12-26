import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { isAuthRetryableFetchError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useAuth } from '../components/auth/auth-context'
import { clearIdleLogoutReason, hasIdleLogoutReason, markActivity, recordAuthEvent } from '../lib/session-security'
import { Captcha, captchaEnabled, type CaptchaHandle } from '../components/auth/Captcha'
import { ActiveSessionNotice } from './ActiveSessionNotice'
import '../styles/app/Account.css'
import { readPreference } from '../lib/device-preference'
import { initialRole, LAST_ROLE_KEY, loginRoles, RolePicker } from './login-roles'
import { clearThrottle, formatWait, isRateLimitError, readThrottle, registerFailure, registerServerLimit, remainingLockMs, writeThrottle, type ThrottleState } from '../lib/login-throttle'
import { SCHOOL } from '../config/school'

export function Login() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { session, loading, error: sessionError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const captcha = useRef<CaptchaHandle>(null)
  const [selectedRole, setSelectedRole] = useState(() => initialRole(searchParams.get('ruang'), initialRole(readPreference(LAST_ROLE_KEY), 'student')))
  const activeRole = loginRoles.find(role => role.id === selectedRole) ?? loginRoles[0]
  const RoleIcon = activeRole.icon
  const [idleNotice] = useState(() => searchParams.get('sesi') === 'berakhir' || hasIdleLogoutReason())
  useEffect(() => { if (!session) clearIdleLogoutReason() }, [session])
  const [throttle, setThrottle] = useState<ThrottleState>(readThrottle)
  const [now, setNow] = useState(() => Date.now())
  const lockMs = remainingLockMs(throttle, now)
  const locked = lockMs > 0
  useEffect(() => {
    if (!locked) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [locked])
  function saveThrottle(next: ThrottleState) { writeThrottle(next); setThrottle(next); setNow(Date.now()) }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    // Baca ulang agar kegagalan di tab lain ikut dihitung.
    const current = readThrottle()
    if (remainingLockMs(current, Date.now()) > 0) { setThrottle(current); setNow(Date.now()); return }
    const client = supabase
    if (!client) {
      setError('Konfigurasi Supabase belum tersedia. Periksa pengaturan sekolah.')
      return
    }
    if (captchaEnabled && !captchaToken) { setError('Selesaikan pemeriksaan keamanan terlebih dahulu.'); return }

    setBusy(true)
    setError('')
    try {
      const { error: failure } = await client.auth.signInWithPassword({ email: email.trim(), password, options: captchaEnabled ? { captchaToken } : undefined })
      if (failure && isRateLimitError(failure)) {
        saveThrottle(registerServerLimit(current, Date.now()))
        setError('')
      } else if (isAuthRetryableFetchError(failure)) {
        // Kata sandi belum sempat diperiksa, jadi tidak dihitung sebagai percobaan yang salah.
        setError('Server belum bisa dihubungi. Periksa internet, lalu coba lagi.')
      } else if (failure) {
        const next = registerFailure(current, Date.now())
        saveThrottle(next)
        setError(next.lockedUntil ? '' : 'Tidak dapat masuk. Periksa email dan kata sandi, lalu coba lagi.')
      } else {
        clearThrottle()
        markActivity()
        void recordAuthEvent(client, 'login')
        // Kabar masuk ke AuthProvider bisa tertahan pemeriksaan sesi lama; tanpa menunggunya dashboard tampil sebagai gagal.
        await client.auth.getSession()
        navigate('/dashboard', { replace: true })
      }
    } catch { setError('Koneksi bermasalah. Silakan coba lagi.') }
    finally { setBusy(false); captcha.current?.reset() }
  }
  if (loading) return <section className="login" role="status">Memuat sesi…</section>
  if (session) return <ActiveSessionNotice destination="login" />
  return <section className={`login login-page login-role-${activeRole.id}`} aria-labelledby="login-title" data-role={activeRole.id}>
    <div className="login-intro">
      <p className="login-kicker">{SCHOOL.name}</p>
      <h1 id="login-title">{activeRole.title}</h1>
      <p>{activeRole.detail}</p>
      <div className="login-role-art" aria-hidden="true">
        <span className="login-art-orbit" />
        <span className="login-art-icon"><RoleIcon /></span>
        {activeRole.id === 'student' && <><span className="login-art-spark login-art-spark-one">✦</span><span className="login-art-spark login-art-spark-two">✿</span><span className="login-art-doodle">Ayo belajar!</span></>}
      </div>
      <RolePicker legend="Masuk sebagai" selected={selectedRole} onSelect={id => { setSelectedRole(id); setSearchParams({ ruang: id }, { replace: true }) }} />
      <p className="login-role-note">Pilihan ini mengubah tampilan saja. Layanan dan hak akses mengikuti peran pada akun sekolah Anda.</p>
    </div>
    <div className="login-panel">
    <h2>Masuk sebagai {activeRole.label}</h2><p>Gunakan email dan kata sandi akun sekolah Anda.</p>
    {idleNotice && <p className="status" role="status">Sesi berakhir karena tidak ada aktivitas selama 30 menit. Silakan masuk kembali.</p>}
    <form onSubmit={submit}>
      <label htmlFor="email">Email</label><input id="email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} disabled={busy} />
      <label htmlFor="password">Kata sandi</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
      <Captcha ref={captcha} action="login" onToken={setCaptchaToken} />
      {lockMs > 0
        ? <p className="error" role="alert">Terlalu banyak percobaan masuk. Tunggu {formatWait(lockMs)} sebelum mencoba lagi, atau gunakan "Lupa kata sandi?".</p>
        : (error || sessionError) && <p className="error" role="alert">{error || sessionError}</p>}
      <button className="button" type="submit" disabled={busy || lockMs > 0}>{busy ? 'Sedang masuk…' : lockMs > 0 ? 'Tunggu sebentar…' : 'Masuk'}</button>
    </form><p><Link to="/lupa-kata-sandi">Lupa kata sandi?</Link></p><p className="help">Belum punya akun? <Link to={`/daftar?ruang=${activeRole.id}`}>Daftar sebagai {activeRole.label}</Link></p><Link to="/">Kembali ke beranda</Link>
    </div>
  </section>
}
