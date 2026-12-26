import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Link } from 'react-router-dom'
import { KeyRound, UserRound, type LucideIcon } from 'lucide-react'
import { useAuth } from '../components/auth/auth-context'
import { supabase } from '../lib/supabase'
import { normalisasiError } from '../lib/api/errors'
import { canManageAnnouncements, canReadAnnouncements, type Announcement } from '../lib/announcements'
import { schoolRoleLabels } from '../lib/school'
import { canReadDashboardOverview, isPrincipal } from '../utils/permissions'
import { getDashboardOverview, type DashboardOverview } from '../lib/dashboard-overview'
import { prefersReducedMotion } from '../lib/motion/animeMotion'
import { AdminServiceCenter } from './dashboard/AdminServiceCenter'
import { StudentWorkspace } from './dashboard/StudentWorkspace'
import { TeacherWorkspace } from './dashboard/TeacherWorkspace'
import { PrincipalWorkspace } from './dashboard/PrincipalWorkspace'
import { ParentWorkspace } from './dashboard/ParentWorkspace'
import { WorkspaceContext } from './dashboard/workspace-context'
import { personaFor } from './dashboard/role-persona'
import { callName, greetingFor, isSchoolHoliday, todayLabel } from './dashboard/personalization'
import { SCHOOL } from '../config/school'
import '../styles/app/Dashboard.css'
import { formatSchoolDate } from '../utils/date'

type SchoolProfile = { full_name: string; role: string }
// Hasil satu kali pemuatan. `null` berarti belum diketahui, bukan kosong.
type DashboardNews = { overview: DashboardOverview | null; recent: Announcement[] | null; publishedCount: number | null; draftCount: number | null; error: string }
const noNews: DashboardNews = { overview: null, recent: null, publishedCount: null, draftCount: null, error: '' }
// Disimpan sebagai satu paket supaya angka milik satu peran tidak pernah tampil di ruang peran lain.
type DashboardView = { profile: SchoolProfile; news: DashboardNews | null }

async function loadNews(client: SupabaseClient, role: string): Promise<DashboardNews> {
  if (canReadDashboardOverview(role)) {
    try {
      const overview = await getDashboardOverview(client)
      const { recent, published_count: publishedCount, draft_count: draftCount } = overview.announcements
      return { overview, recent, publishedCount, draftCount, error: '' }
    } catch {
      return { ...noNews, error: 'Ringkasan dashboard belum dapat dimuat. Pilih Muat ulang untuk mencoba lagi.' }
    }
  }
  if (!canReadAnnouncements(role)) return noNews

  const requests = [
    client.from('announcements').select('id, title, body, status, created_at')
      .eq('status', 'published').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(3),
    client.from('announcements').select('id', { count: 'exact', head: true }).eq('status', 'published'),
  ]
  if (canManageAnnouncements(role)) requests.push(client.from('announcements').select('id', { count: 'exact', head: true }).eq('status', 'draft'))
  const results = (await Promise.allSettled(requests)).map(result => result.status === 'fulfilled' && !result.value.error ? result.value : null)
  const [list, published, draft] = results
  return {
    overview: null,
    recent: list && (list.data as Announcement[] ?? []),
    publishedCount: published?.count ?? null,
    draftCount: draft?.count ?? null,
    error: results.includes(null) ? 'Sebagian informasi pengumuman belum dapat dimuat. Silakan coba lagi.' : '',
  }
}

function QuickLink({ to, icon: Icon, title, detail }: { to: string; icon: LucideIcon; title: string; detail: string }) {
  return <Link to={to} data-reveal><Icon size={20} aria-hidden="true"/><span className="quick-copy"><strong>{title}</strong><small>{detail}</small></span></Link>
}

const workspaces = [
  { role: 'administrator', variant: 'admin', title: 'Pusat kendali administrator', view: AdminServiceCenter },
  { role: 'student', variant: 'student', title: 'Ruang belajarku', view: StudentWorkspace },
  { role: 'teacher', variant: 'teacher', title: 'Ruang kerja guru', view: TeacherWorkspace },
  { role: 'principal', variant: 'principal', title: 'Ruang kepemimpinan sekolah', view: PrincipalWorkspace },
  { role: 'parent', variant: 'parent', title: 'Ruang keluarga', view: ParentWorkspace },
]

function DashboardServices({ role, userId }: { role?: string; userId: string }) {
  const workspace = workspaces.find(item => item.role === role)
  const Workspace = workspace?.view
  const identity = useMemo(() => role ? { userId, role } : null, [role, userId])
  return <WorkspaceContext.Provider value={identity}><section className={workspace ? `quick-access quick-access--${workspace.variant}` : 'quick-access'} aria-labelledby="quick-access">
    <h2 id="quick-access">{workspace?.title ?? 'Akses cepat'}</h2>
    {Workspace ? <Workspace/> : <div className="quick-access-grid">
      <QuickLink to="/akun" icon={UserRound} title="Profil saya" detail="Lengkapi nama dan periksa peran akun."/>
      <QuickLink to="/kata-sandi" icon={KeyRound} title="Keamanan akun" detail="Perbarui kata sandi akun sekolah."/>
    </div>}
  </section></WorkspaceContext.Provider>
}

export function Dashboard() {
  const { session } = useAuth()
  return session ? <SchoolDashboard key={session.user.id} userId={session.user.id}/> : null
}

function SchoolDashboard({ userId }: { userId: string }) {
  // `news` kosong sampai kabar untuk peran ini selesai dimuat; setelah itu muat ulang mempertahankan layar yang ada.
  const [view, setView] = useState<DashboardView | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const profile = view?.profile ?? null
  const news = view?.news ?? null
  const preparing = loading && !news

  useEffect(() => {
    if (preparing || !profile || prefersReducedMotion() || !('IntersectionObserver' in window)) return
    const targets = document.querySelectorAll<HTMLElement>('.dashboard [data-reveal]')
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' })
    targets.forEach((target, index) => {
      target.classList.add('reveal-ready')
      target.style.setProperty('--reveal-delay', `${Math.min(index, 5) * 45}ms`)
      observer.observe(target)
    })
    return () => observer.disconnect()
  }, [preparing, profile])

  useEffect(() => {
    let active = true
    setLoading(true)
    setProfileError('')

    const client = supabase
    if (!client) {
      if (active) {
        setProfileError('Konfigurasi Supabase belum tersedia. Periksa pengaturan sekolah.')
        setLoading(false)
      }
      return () => { active = false }
    }

    const load = async () => {
      try {
        const { data, error, status } = await client.from('profiles').select('full_name, role').eq('id', userId).maybeSingle()
        // Status HTTP disertakan karena gateway bisa menolak akses tanpa kode galat yang dikenal.
        if (error) throw normalisasiError({ ...error, status })
        if (!active) return
        if (!data) {
          setView(null)
          setProfileError('Profil sekolah belum tersedia. Hubungi administrator sekolah.')
          return
        }
        // Peran sama: layar lama bertahan sampai data baru siap, lalu diganti sekaligus.
        // Pemuatan pertama atau peran berubah: ruang peran itu langsung tampil, tanpa angka lama.
        setView(current => current?.profile.role === data.role ? current : { profile: data, news: null })
        const latest = await loadNews(client, data.role)
        if (active) setView({ profile: data, news: latest })
      } catch (error) {
        if (!active) return
        // Akses ditolak (sesi habis atau kode 2FA belum dimasukkan): data sekolah tidak boleh tertinggal di layar.
        if (['forbidden', 'unauthenticated'].includes(normalisasiError(error).code)) setView(null)
        setProfileError('Profil belum dapat dimuat. Periksa koneksi atau hubungi administrator sekolah.')
      } finally { if (active) setLoading(false) }
    }
    void load()
    return () => { active = false }
  }, [userId, attempt])

  const { overview, recent, publishedCount, draftCount, error: newsError } = news ?? noNews
  const canRead = canReadAnnouncements(profile?.role ?? null)
  const canManage = canManageAnnouncements(profile?.role ?? null)
  const persona = personaFor(profile?.role)
  const now = new Date()
  const today = todayLabel(now)
  const name = callName(profile?.role, profile?.full_name)
  const greeting = `${greetingFor(now)}${name ? `, ${name}` : ''}${profile?.role === 'student' ? '!' : '.'}`
  const newsCounts = [publishedCount !== null && `${publishedCount} terbit`, canManage && draftCount !== null && `${draftCount} draf`].filter(Boolean).join(' · ')
  return <section className={`board dashboard${persona && profile ? ` dashboard--${profile.role}` : ''}`}>
    <div className="board-heading dashboard-heading"><div>
      <p className="dashboard-meta"><span>{today}</span>{profile?.full_name.trim() && <span>{profile.full_name}</span>}{profile && <span className="role-stamp"><span className="sr-only">Anda masuk sebagai </span><strong>{schoolRoleLabels[profile.role] ?? 'Belum tersedia'}</strong></span>}</p>
      <h1>{persona?.spaceTitle ?? 'Dashboard'}</h1>
      {profile && <p className="dashboard-greeting">{persona ? `${persona.hello}! ` : ''}{greeting}</p>}
      <p>{persona?.lead ?? 'Kabar sekolah, ringkasan kelas, dan layanan akun Anda.'}</p>
      {persona && <p className="dashboard-day-note">{isSchoolHoliday(now) ? persona.dayNote.holiday : persona.dayNote.school}</p>}
    </div><button className="refresh-button" type="button" disabled={loading} onClick={() => setAttempt(value => value + 1)}>{loading ? 'Memuat…' : 'Muat ulang'}</button></div>
    {preparing ? <p role="status">Menyiapkan dashboard…</p> : <>
      {loading && <p className="sr-only" role="status">Memperbarui dashboard…</p>}
      {profileError && <p className="error" role="alert">{profile ? 'Data terbaru belum dapat dimuat. Yang tampil adalah hasil pemuatan sebelumnya. Periksa koneksi, lalu pilih Muat ulang.' : profileError}</p>}
      {profile && persona && <section className={`role-space role-space--${profile.role}`} data-reveal aria-labelledby="role-space-title">
        <span className="role-persona-emblem" aria-hidden="true"><persona.icon size={18} strokeWidth={1.5}/></span>
        <div className="role-persona">
          <p className="role-space-label" id="role-space-title">{persona.character} di {SCHOOL.name}</p>
          <ul className="role-persona-traits" aria-label="Karakter ruang">{persona.traits.map(trait => <li key={trait}>{trait}</li>)}</ul>
          <p className="role-space-body">{persona.spaceBody}</p>
        </div>
        <a href="#quick-access">{persona.spaceAction}</a>
      </section>}
      {profile && !canRead && <p className="status">Akun Anda menunggu penetapan peran sekolah. Anda tetap dapat melengkapi nama dan mengubah kata sandi melalui menu akun.</p>}
      {profile && !profile.full_name.trim() && <p className="status">Lengkapi nama agar akun Anda mudah dikenali. <Link to="/akun">Lengkapi profil</Link></p>}
      {canRead && <>
        {overview && <section className="dashboard-section" aria-labelledby="school-overview">
          <div className="section-heading"><h2 id="school-overview">Ringkasan data sekolah</h2><p>Jumlah registri aktif dari layanan ringkasan dashboard</p></div>
          <div className="dashboard-stats dashboard-ledger">
            <article data-reveal aria-label="Siswa aktif"><span>Siswa aktif</span><strong>{overview.active.students}</strong><Link to="/sekolah/students">Lihat siswa aktif</Link></article>
            <article data-reveal aria-label="Guru aktif"><span>Guru aktif</span><strong>{overview.active.teachers}</strong><Link to="/sekolah/teachers">Lihat guru aktif</Link></article>
            <article data-reveal aria-label="Kelas aktif"><span>Kelas aktif</span><strong>{overview.active.classes}</strong><Link to="/sekolah/school_classes">Lihat kelas aktif</Link></article>
          </div>
        </section>}
        {overview && isPrincipal(profile?.role) && <PrincipalOverview overview={overview}/>}
        {newsError && !loading && <p className="error" role="alert">{newsError}</p>}
        <section className="dashboard-section dashboard-news" aria-labelledby="latest-news">
          <div className="section-heading section-heading--row"><div><h2 id="latest-news">Kabar terbaru</h2>{newsCounts && <p className="news-counts">Pengumuman {newsCounts}</p>}</div><Link to="/pengumuman">Lihat semua</Link></div>
          {recent?.length ? recent.map(item => <article className="news-preview" data-reveal key={item.id}><time dateTime={item.created_at}>{formatSchoolDate(item.created_at)}</time><h3>{item.title}</h3><p>{item.body.length > 220 ? `${item.body.slice(0, 220)}…` : item.body}</p></article>) : recent && !newsError && <p className="empty">Belum ada pengumuman terbit. Kabar sekolah akan tampil di sini.</p>}
        </section>
      </>}
    </>}
    <DashboardServices role={profile?.role} userId={userId}/>
  </section>
}

const supervisionStages = [
  { key: '1', label: 'Pra-observasi' },
  { key: '2', label: 'Observasi' },
  { key: '3', label: 'Pasca-observasi' },
  { key: '4', label: 'Tindak lanjut' },
] as const

// Tahapan supervisi dibaca berurutan: satu bilah proporsi, lalu jumlah per tahap.
function PrincipalOverview({ overview }: { overview: DashboardOverview }) {
  const total = supervisionStages.reduce((sum, stage) => sum + overview.supervision_stages[stage.key], 0)
  return <section className="dashboard-section principal-overview" data-reveal aria-labelledby="principal-overview-title">
    <div className="section-heading"><h2 id="principal-overview-title">Ringkasan kepala sekolah</h2><p>Jumlah sesi menurut tahap terakhir dan modul ajar yang perlu ditinjau. Draf pribadi guru tidak dihitung.</p></div>
    <div className="principal-grid">
      <div className="principal-block">
        <p className="principal-block-label">Sesi supervisi <span>{total} sesi</span></p>
        <div className="stage-bar" aria-hidden="true">{total > 0 && supervisionStages.map(stage => <span key={stage.key} className={`stage-bar-segment stage-${stage.key}`} style={{ flexGrow: overview.supervision_stages[stage.key] }}/>)}</div>
        <div className="stage-list">{supervisionStages.map(stage => <article key={stage.key} className={`principal-metric supervision stage-${stage.key}`} aria-label={stage.label}><span>{stage.label}</span><strong>{overview.supervision_stages[stage.key]}</strong></article>)}</div>
        <Link className="principal-link" to="/supervisi">Buka supervisi</Link>
      </div>
      <div className="principal-block principal-block--modules">
        <p className="principal-block-label">Modul ajar</p>
        <div className="module-list">
          <article className="principal-metric submitted" aria-label="Perlu ditinjau"><span>Perlu ditinjau</span><strong>{overview.teaching_modules.submitted}</strong></article>
          <article className="principal-metric returned" aria-label="Dikembalikan"><span>Dikembalikan</span><strong>{overview.teaching_modules.returned}</strong></article>
        </div>
        <Link className="principal-link" to="/modul-ajar">Buka modul ajar</Link>
      </div>
    </div>
  </section>
}
