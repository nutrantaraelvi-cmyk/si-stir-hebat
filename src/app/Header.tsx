import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Bell, BookOpen, CalendarDays, CalendarX, CircleUser, ClipboardCheck, Eye, FileText, GraduationCap, HeartHandshake, House, LayoutDashboard, Library, Link2, ListTodo, Megaphone, Menu, MessagesSquare, NotebookPen, School, ScrollText, Sparkles, Trash2, UserCheck, UserPen, UsersRound, type LucideIcon } from 'lucide-react'
import { DeviceNotices } from '../features/device/DeviceNotices'
import { InstallMenuItem } from '../features/device/InstallGuide'
import { useOnline } from '../features/device/use-online'
import { canReadMasterData } from '../features/school/master'
import { PendingAccountsBell } from '../features/school/PendingAccountsBell'
import { canReadAnnouncements } from '../lib/announcements'
import { normalisasiError } from '../lib/api/errors'
import { fetchOwnRole } from '../lib/api/own-role'
import { usePreference, writePreference } from '../lib/device-preference'
import { supabase } from '../lib/supabase'
import { canAccessCommunication, canReadAbsenceReports, canReadAccountLinks, canReadAssessments, canReadAuditLog, canReadAttendance, canReadGuardianPortal, canReadHabits, canReadJournals, canReadLearning, canReadNotifications, canReadSchedules, canReadSchoolDocuments, canReadSupervision, canReadTeacherAttendance, canReadTeachingModules, canReadDeletionRequests, canReviewDataChanges } from '../utils/permissions'
import { useAuth } from '../components/auth/auth-context'
import { unreadBadge, unreadLabel, useUnreadNotifications, type UnreadState } from '../features/notifications/use-unread-notifications'
import { parsePreferences, preferencesKey, quickItems } from './dashboard/personalization'
import { LAST_ROLE_KEY } from './login-roles'
import '../styles/app/Header.css'
import { SCHOOL } from '../config/school'

type NavItem = { to: string; label: string }

// Ikon hanya untuk navigasi ponsel (bilah bawah dan menu "Lainnya").
const NAV_ICONS: Record<string, LucideIcon> = {
  '/': House, '/dashboard': LayoutDashboard, '/sekolah': School, '/akun-sekolah': UsersRound, '/perubahan-data': UserPen,
  '/absensi': ClipboardCheck, '/absensi-guru': UserCheck, '/jurnal': NotebookPen, '/modul-ajar': BookOpen,
  '/materi': Library, '/tugas': ListTodo, '/asesmen': GraduationCap, '/jadwal': CalendarDays,
  '/komunikasi': MessagesSquare, '/supervisi': Eye, '/pengumuman': Megaphone, '/dokumen': FileText,
  '/tautan-akun': Link2, '/ruang-orang-tua': HeartHandshake, '/laporan-ketidakhadiran': CalendarX,
  '/notifikasi': Bell, '/kebiasaan': Sparkles, '/audit': ScrollText, '/penghapusan-data': Trash2, '/akun': CircleUser,
}

// Label ringkas yang muat di bilah bawah ponsel; pembaca layar tetap mendengar label lengkap.
const SHORT_LABELS: Record<string, string> = { '/dashboard': 'Dasbor', '/sekolah': 'Sekolah', '/akun-sekolah': 'Pengguna', '/absensi-guru': 'Absen guru', '/ruang-orang-tua': 'Ruang ortu', '/laporan-ketidakhadiran': 'Izin', '/materi': 'Materi', '/tugas': 'Tugas', '/modul-ajar': 'Modul' }

function NavIcon({ to }: { to: string }) {
  const Icon = NAV_ICONS[to]
  return Icon ? <Icon className="nav-icon" size={20} strokeWidth={2.2} aria-hidden="true" /> : null
}

function navItems(role: string | null): NavItem[] {
  const items: NavItem[] = [
    { to: '/', label: 'Beranda' },
    { to: '/dashboard', label: 'Dashboard' },
  ]
  if (canReadMasterData('school_settings', role)) items.push({ to: '/sekolah', label: 'Data sekolah' })
  if (role === 'administrator') items.push({ to: '/akun-sekolah', label: 'Akun sekolah' })
  if (canReviewDataChanges(role)) items.push({ to: '/perubahan-data', label: 'Perubahan data' })
  if (canReadAttendance(role)) items.push({ to: '/absensi', label: 'Absensi' })
  if (canReadTeacherAttendance(role)) items.push({ to: '/absensi-guru', label: 'Absensi guru' })
  if (canReadJournals(role)) items.push({ to: '/jurnal', label: 'Jurnal' })
  if (canReadTeachingModules(role)) items.push({ to: '/modul-ajar', label: 'Modul Ajar' })
  if (canReadLearning(role)) items.push({ to: '/materi', label: 'Materi Kelas' })
  if (canReadLearning(role)) items.push({ to: '/tugas', label: 'Tugas Kelas' })
  if (canReadAssessments(role)) items.push({ to: '/asesmen', label: 'Asesmen' })
  if (canReadSchedules(role)) items.push({ to: '/jadwal', label: 'Jadwal' })
  if (canAccessCommunication(role)) items.push({ to: '/komunikasi', label: 'Komunikasi' })
  if (canReadSupervision(role)) items.push({ to: '/supervisi', label: 'Supervisi' })
  if (canReadAnnouncements(role)) items.push({ to: '/pengumuman', label: 'Pengumuman' })
  if (canReadSchoolDocuments(role)) items.push({ to: '/dokumen', label: 'Dokumen sekolah' })
  if (canReadAccountLinks(role)) items.push({ to: '/tautan-akun', label: 'Tautan akun' })
  if (canReadGuardianPortal(role)) items.push({ to: '/ruang-orang-tua', label: 'Ruang Orang Tua' })
  if (canReadAbsenceReports(role)) items.push({ to: '/laporan-ketidakhadiran', label: 'Laporan ketidakhadiran' })
  if (canReadNotifications(role)) items.push({ to: '/notifikasi', label: 'Notifikasi' })
  if (canReadHabits(role)) items.push({ to: '/kebiasaan', label: '7 Kebiasaan' })
  if (canReadAuditLog(role)) items.push({ to: '/audit', label: 'Audit log' })
  if (canReadDeletionRequests(role)) items.push({ to: '/penghapusan-data', label: 'Penghapusan data' })
  items.push({ to: '/akun', label: 'Akun' })
  return items
}

// Dibaca ulang setiap token berganti dan setiap koneksi kembali. Akun ber-2FA mendapat
// token aal1 lebih dulu; database menolak permintaannya (42501) sampai kode dimasukkan,
// lalu token aal2 baru memicu pembacaan ulang tanpa perlu memuat ulang halaman.
// Gangguan sementara tidak memangkas menu yang sudah tampil; hak akses tetap dijaga RLS.
// Selama peran belum pasti, pindah halaman ikut memeriksanya lagi, jadi akun yang baru
// disetujui mendapat menu lengkap tanpa memuat ulang aplikasi.
function useRole(userId: string, token: string, locationKey: string) {
  const [role, setRole] = useState<string | null>(null)
  const online = useOnline()
  const wasOffline = useRef(false)
  const visit = role === null || role === 'pending' ? locationKey : ''

  useEffect(() => {
    const client = supabase
    if (!client) return
    if (!online) { wasOffline.current = true; return }

    const controller = new AbortController()
    fetchOwnRole(client, userId, { signal: controller.signal, segarkan: wasOffline.current }).then(setRole, failure => {
      if (!controller.signal.aborted && !normalisasiError(failure).retryable) setRole(null)
    })
    wasOffline.current = false
    return () => controller.abort()
  }, [userId, token, online, visit])

  return role
}

function NavItemLink({ item, unread, icon = false, compact = false }: { item: NavItem; unread?: UnreadState; icon?: boolean; compact?: boolean }) {
  const short = SHORT_LABELS[item.to]
  const label = !icon ? item.label
    : <><NavIcon to={item.to} />{short && compact
      ? <><span className="nav-label" aria-hidden="true">{short}</span><span className="sr-only">{item.label}</span></>
      : <span className="nav-label">{item.label}</span>}</>
  if (item.to !== '/notifikasi' || !unread) return <NavLink to={item.to} end={item.to === '/'}>{label}</NavLink>
  const badge = unreadBadge(unread)
  return <NavLink to={item.to} aria-label={unreadLabel(unread)} className="nav-notification-link">
    {label}{badge && <span className={`nav-unread-count${unread.state === 'error' ? ' is-error' : ''}`} aria-hidden="true">{badge}</span>}
  </NavLink>
}

function NavLinks({ items, unread, icon = false }: { items: NavItem[]; unread?: UnreadState; icon?: boolean }) {
  return <>{items.map(item => <NavItemLink key={item.to} item={item} unread={unread} icon={icon} />)}</>
}

function NavigationDrawer({ items, unread, onDismiss }: { items: NavItem[]; unread: UnreadState; onDismiss: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    // A long menu makes the panel a focusable scroller; start on the close button instead.
    closeRef.current?.focus()
    return () => dialog?.close()
  }, [])

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1000px)')
    const onResize = () => { if (desktop.matches) onDismiss() }
    onResize()
    desktop.addEventListener('change', onResize)
    return () => desktop.removeEventListener('change', onResize)
  }, [onDismiss])

  return <dialog ref={dialogRef} className="nav-drawer" id="nav-drawer" aria-labelledby="drawer-title"
    onCancel={event => { event.preventDefault(); onDismiss() }}
    onClick={event => { if (event.target === event.currentTarget) onDismiss() }}>
    <div className="nav-drawer-panel">
      <div className="nav-drawer-head">
        <h2 id="drawer-title">Menu lainnya</h2>
        <button ref={closeRef} type="button" onClick={onDismiss}>Tutup</button>
      </div>
      <nav aria-label="Menu tambahan"><NavLinks items={items} unread={unread} icon /></nav>
      <InstallMenuItem />
    </div>
  </dialog>
}

function SessionNavigation({ userId, token }: { userId: string; token: string }) {
  const location = useLocation()
  const role = useRole(userId, token, location.key)
  const [open, setOpen] = useState(false)
  const items = navItems(role)
  const preferences = usePreference(role && preferencesKey(userId, role))
  const primary = quickItems(items, parsePreferences(preferences))
  const overflow = items.filter(item => !primary.includes(item))
  const unread = useUnreadNotifications(userId, canReadNotifications(role))
  const overflowHasNotifications = overflow.some(item => item.to === '/notifikasi')
  const overflowBadge = overflowHasNotifications ? unreadBadge(unread) : ''

  useEffect(() => { setOpen(false) }, [location.key])
  useEffect(() => { if (role && role !== 'pending') writePreference(LAST_ROLE_KEY, role) }, [role])

  return <>
    {role === 'administrator' && <PendingAccountsBell />}
    <nav className="main-nav" aria-label="Navigasi utama">
      <NavLinks items={items} unread={unread} />
    </nav>
    <nav className="bottom-nav" aria-label="Navigasi cepat">
      {primary.map(item => <NavItemLink key={item.to} item={item} unread={unread} icon compact />)}
      {overflow.length > 0 && <button type="button" className="nav-notification-link" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'nav-drawer' : undefined}
        aria-describedby={overflowHasNotifications && unread.state !== 'loading' ? 'nav-overflow-unread' : undefined} onClick={() => setOpen(true)}>
        <Menu className="nav-icon" size={20} strokeWidth={2.2} aria-hidden="true" /><span className="nav-label">Lainnya</span>{overflowBadge && <span className={`nav-unread-count${unread.state === 'error' ? ' is-error' : ''}`} aria-hidden="true">{overflowBadge}</span>}
      </button>}
      {overflowHasNotifications && unread.state !== 'loading' && <span id="nav-overflow-unread" className="sr-only">{unreadLabel(unread)}</span>}
    </nav>
    {open && overflow.length > 0 && <NavigationDrawer items={overflow} unread={unread} onDismiss={() => setOpen(false)} />}
  </>
}

export function Header() {
  const { session, loading } = useAuth()

  return <><header className="header">
    <Link className="brand" to="/">
      <span className="logo" aria-hidden="true">S</span>
      <span>{SCHOOL.appNameParts[0]} <strong>{SCHOOL.appNameParts[1]}</strong><small>{SCHOOL.name.toUpperCase()}</small></span>
    </Link>
    {!loading && (session
      ? <SessionNavigation key={session.user.id} userId={session.user.id} token={session.access_token} />
      : <nav className="guest-nav" aria-label="Navigasi utama"><NavLink to="/" end>Beranda</NavLink><NavLink to="/login">Masuk</NavLink></nav>)}
  </header>
  <DeviceNotices signedIn={!!session} /></>
}
