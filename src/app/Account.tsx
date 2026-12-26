import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, KeyRound, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../components/auth/auth-context'
import { Profile, type ProfileData } from './Profile'
import { RoleProfile } from './profile/RoleProfile'
import { initialsOf, isProfileRole } from './profile/role-profile'
import { personaFor } from './dashboard/role-persona'
import { schoolRoleLabels } from '../lib/school'
import { recordAuthEvent } from '../lib/session-security'
import { DeviceCard } from '../features/device/DeviceCard'
import { TwoFactorCard } from '../features/two-factor/TwoFactorCard'
import '../styles/app/Account.css'
import { SCHOOL } from '../config/school'

export { Login } from './Login'
export { Register } from './Register'

export function Account() {
  const { session } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const persona = personaFor(profile?.role)
  const PersonaIcon = persona?.icon
  const roleClass = profile && isProfileRole(profile.role) ? ` account-page-${profile.role}` : ''
  async function signOut(scope: 'local' | 'global') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const client = supabase
      if (!client) {
        setError('Konfigurasi Supabase belum tersedia.')
        return
      }
      await recordAuthEvent(client, scope === 'global' ? 'logout_all' : 'logout')
      const { error: failure } = await client.auth.signOut({ scope })
      if (failure) setError('Belum berhasil keluar. Silakan coba lagi.')
    } catch { setError('Koneksi bermasalah. Silakan coba lagi.') }
    finally { setBusy(false) }
  }
  return (
    <section className={`board account-page${roleClass}`} aria-labelledby="account-title">
      <header className="account-heading">
        <span className="account-avatar" aria-hidden="true">{profile ? initialsOf(profile.full_name, session?.user.email) : <UserRound />}</span>
        <div className="account-heading-text">
          <p className="account-kicker">Profil {profile ? (schoolRoleLabels[profile.role] ?? 'pengguna').toLocaleLowerCase('id-ID') : 'pengguna'}</p>
          <h1 id="account-title">{profile?.full_name.trim() || 'Akun sekolah'}</h1>
          <p>{profile?.role === 'student'
            ? 'Lihat data dirimu dan atur keamanan akunmu di sini.'
            : `Kelola identitas, data peran, dan keamanan akun yang digunakan di ${SCHOOL.appName}.`}</p>
          {persona && PersonaIcon && <p className="account-persona">
            <span className="account-persona-badge"><PersonaIcon aria-hidden="true" />{persona.character}</span>
            <span className="sr-only">Sifat ruang: </span>
            {persona.traits.map(trait => <span key={trait} className="account-persona-trait">{trait}</span>)}
          </p>}
        </div>
      </header>

      <div className="account-grid">
        <article className="account-card account-profile">
          <div className="account-card-heading">
            <span className="account-card-icon" aria-hidden="true"><UserRound /></span>
            <div>
              <h2>Identitas akun</h2>
              <p>Identitas yang ditampilkan pada layanan sekolah.</p>
            </div>
          </div>
          {session && <dl className="account-meta">
            <div>
              <dt>Email akun</dt>
              <dd>{session.user.email}</dd>
            </div>
            {supabase && <div>
              <dt>ID akun</dt>
              <dd><code>{session.user.id}</code></dd>
            </div>}
          </dl>}
          {session && <Profile key={session.user.id} userId={session.user.id} onProfile={setProfile} />}
        </article>

        {session && profile && isProfileRole(profile.role) && <RoleProfile key={`${session.user.id}-${profile.role}`} role={profile.role} userId={session.user.id} />}

        <aside className="account-card account-actions" aria-label="Tindakan akun">
          <div className="account-card-heading">
            <span className="account-card-icon" aria-hidden="true"><ShieldCheck /></span>
            <div>
              <h2>Keamanan dan akses</h2>
              <p>Lanjutan pengaturan akun.</p>
            </div>
          </div>
          <nav className="account-links" aria-label="Layanan akun">
            <Link to="/kata-sandi">
              <KeyRound aria-hidden="true" />
              <span><strong>Ubah kata sandi</strong><small>Perbarui kredensial akun</small></span>
            </Link>
            <Link to="/pengumuman">
              <Bell aria-hidden="true" />
              <span><strong>Pengumuman sekolah</strong><small>Buka kabar terbaru</small></span>
            </Link>
          </nav>
          {supabase && session && <TwoFactorCard key={session.user.id} client={supabase} />}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button account-sign-out" type="button" disabled={busy} onClick={() => void signOut('local')}>
            <LogOut aria-hidden="true" />
            {busy ? 'Sedang keluar…' : 'Keluar'}
          </button>
          <button className="text-button account-sign-out-all" type="button" disabled={busy} onClick={() => void signOut('global')}>
            Keluar dari semua perangkat
          </button>
          <p className="help">Sesi berakhir otomatis setelah 30 menit tanpa aktivitas. Gunakan &ldquo;Keluar dari semua perangkat&rdquo; bila akun pernah dipakai di HP atau komputer lain.</p>
        </aside>

        <DeviceCard />
      </div>
    </section>
  )
}
