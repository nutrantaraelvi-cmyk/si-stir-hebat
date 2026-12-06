import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpenCheck, ChevronRight, GraduationCap, HeartHandshake, LayoutDashboard, type LucideIcon } from 'lucide-react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'
import { getDashboardOverview } from '../../lib/dashboard-overview'
import { EmptyState, ErrorNotice } from '../../components/ui/Feedback'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { profileCopy, profileLinks, relationName, summarizeAttendance, type AttendanceSummary, type ProfileRole } from './role-profile'

// Semua data dibaca dengan RLS/RPC yang sudah ada; tidak ada migrasi baru.
// guru/murid: baris registri milik sendiri; wali: RPC guardian_attendance;
// admin/kepsek: RPC dashboard_overview.

type Assignment = { id: string; className: string; subjectName: string }
type Context =
  | { kind: 'teacher'; registry: { code: string; name: string; active: boolean } | null; assignments: Assignment[] }
  | { kind: 'student'; registry: { code: string; name: string } | null; className: string | null; grade: number | null; year: string | null }
  | { kind: 'parent'; children: { id: string; name: string; summary: AttendanceSummary }[] }
  | { kind: 'manager'; active: { students: number; teachers: number; classes: number } }

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; context: Context }

const roleIcons: Record<ProfileRole, LucideIcon> = {
  administrator: LayoutDashboard, principal: LayoutDashboard, teacher: BookOpenCheck, student: GraduationCap, parent: HeartHandshake,
}

async function loadContext(client: SupabaseClient, role: ProfileRole, userId: string, signal: AbortSignal): Promise<Context> {
  if (role === 'administrator' || role === 'principal') {
    const overview = await getDashboardOverview(client)
    return { kind: 'manager', active: overview.active }
  }
  if (role === 'teacher') {
    const own = await client.from('teachers').select('id,code,name,is_active').eq('profile_id', userId).abortSignal(signal).maybeSingle()
    if (own.error) throw own.error
    if (!own.data) return { kind: 'teacher', registry: null, assignments: [] }
    const rows = await client.from('teacher_assignments').select('id,school_classes!inner(name),subjects!inner(name)')
      .eq('teacher_id', own.data.id).eq('is_active', true).limit(50).abortSignal(signal)
    if (rows.error) throw rows.error
    const assignments = (rows.data ?? []).map(row => ({
      id: String(row.id), className: relationName(row.school_classes) ?? 'Kelas', subjectName: relationName(row.subjects) ?? 'Mata pelajaran',
    }))
    return { kind: 'teacher', registry: { code: own.data.code, name: own.data.name, active: own.data.is_active !== false }, assignments }
  }
  if (role === 'student') {
    const own = await client.from('students').select('id,code,name').eq('profile_id', userId).eq('is_active', true).abortSignal(signal).maybeSingle()
    if (own.error) throw own.error
    if (!own.data) return { kind: 'student', registry: null, className: null, grade: null, year: null }
    const enrollment = await client.from('class_enrollments').select('id,school_classes!inner(name,grade),academic_years!inner(name)')
      .eq('student_id', own.data.id).eq('is_active', true).order('created_at', { ascending: false }).limit(1).abortSignal(signal)
    if (enrollment.error) throw enrollment.error
    const row = enrollment.data?.[0]
    const classroom = Array.isArray(row?.school_classes) ? row.school_classes[0] : row?.school_classes
    const grade = typeof classroom?.grade === 'number' ? classroom.grade : null
    return {
      kind: 'student', registry: { code: own.data.code, name: own.data.name },
      className: relationName(row?.school_classes), grade, year: relationName(row?.academic_years),
    }
  }
  const response = await client.rpc('guardian_attendance').abortSignal(signal)
  if (response.error || !Array.isArray(response.data)) throw new Error('Data ananda tidak tersedia')
  const children = response.data
    .filter((child): child is { id: string; name: string; attendance?: unknown } => typeof child?.id === 'string' && typeof child?.name === 'string')
    .map(child => ({ id: child.id, name: child.name, summary: summarizeAttendance(Array.isArray(child.attendance) ? child.attendance : []) }))
  return { kind: 'parent', children }
}

export function RoleProfile({ role, userId }: { role: ProfileRole; userId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const copy = profileCopy[role]
  const links = profileLinks(role)
  const Icon = roleIcons[role]

  useEffect(() => {
    const client = supabase
    if (!client) { setState({ status: 'error' }); return }
    const controller = new AbortController()
    setState({ status: 'loading' })
    loadContext(client, role, userId, controller.signal)
      .then(context => { if (!controller.signal.aborted) setState({ status: 'ready', context }) })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'error' }) })
    return () => controller.abort()
  }, [role, userId, attempt])

  return <section className={`account-card account-role account-role-${role}`} aria-labelledby="account-role-title" aria-busy={state.status === 'loading'}>
    <div className="account-card-heading">
      <span className="account-card-icon" aria-hidden="true"><Icon /></span>
      <div>
        <h2 id="account-role-title">{copy.title}</h2>
        <p>{copy.lead}</p>
      </div>
    </div>

    {state.status === 'loading' && <div className="account-role-skeleton" aria-hidden="true"><span /><span /><span /></div>}
    {state.status === 'loading' && <p className="sr-only">Memuat data peran…</p>}
    {state.status === 'error' && <ErrorNotice onRetry={() => setAttempt(value => value + 1)}>Data peran belum dapat dimuat.</ErrorNotice>}
    {state.status === 'ready' && <RoleDetails context={state.context} />}

    <p className="account-role-note">{copy.changeNote}</p>

    {links.length > 0 && <nav className="account-role-links" aria-label="Pintasan sesuai peran">
      {links.map(link => <Link key={link.to} to={link.to}>
        <span><strong>{link.label}</strong><small>{link.hint}</small></span>
        <ChevronRight aria-hidden="true" />
      </Link>)}
    </nav>}
  </section>
}

function RoleDetails({ context }: { context: Context }) {
  if (context.kind === 'manager') {
    const items = [['Murid aktif', context.active.students], ['Guru aktif', context.active.teachers], ['Kelas aktif', context.active.classes]] as const
    return <dl className="account-stats">
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value.toLocaleString('id-ID')}</dd></div>)}
    </dl>
  }

  if (context.kind === 'teacher') {
    if (!context.registry) return <EmptyState>Akun Anda belum ditautkan ke data guru. Hubungi administrator untuk menautkan akun.</EmptyState>
    return <>
      <dl className="account-facts">
        <div><dt>Nama di registri</dt><dd>{context.registry.name}</dd></div>
        <div><dt>Kode guru</dt><dd><code>{context.registry.code}</code></dd></div>
        <div><dt>Status</dt><dd><StatusBadge tone={context.registry.active ? 'success' : 'warning'}>{context.registry.active ? 'Aktif' : 'Nonaktif'}</StatusBadge></dd></div>
      </dl>
      <h3 className="account-subheading">Penugasan mengajar</h3>
      {context.assignments.length === 0
        ? <EmptyState>Belum ada penugasan kelas aktif.</EmptyState>
        : <ul className="account-chips" aria-label="Kelas dan mata pelajaran yang Anda ampu">
          {context.assignments.map(item => <li key={item.id}><strong>{item.className}</strong><span>{item.subjectName}</span></li>)}
        </ul>}
    </>
  }

  if (context.kind === 'student') {
    if (!context.registry) return <EmptyState>Akunmu belum terhubung dengan data murid. Minta bantuan wali kelas atau admin sekolah ya.</EmptyState>
    return <dl className="account-facts">
      <div><dt>Nama</dt><dd>{context.registry.name}</dd></div>
      <div><dt>Nomor murid</dt><dd><code>{context.registry.code}</code></dd></div>
      <div><dt>Kelas</dt><dd>{context.className ? `${context.className}${context.grade ? ` · Kelas ${context.grade}` : ''}` : 'Belum terdaftar di kelas'}</dd></div>
      {context.year && <div><dt>Tahun ajaran</dt><dd>{context.year}</dd></div>}
    </dl>
  }

  if (context.children.length === 0) return <EmptyState>Belum ada ananda yang terhubung dengan akun ini.</EmptyState>
  return <ul className="account-children">
    {context.children.map(child => <li key={child.id}>
      <span className="account-child-avatar" aria-hidden="true">{Array.from(child.name.trim())[0]?.toLocaleUpperCase('id-ID') ?? '?'}</span>
      <div>
        <strong>{child.name}</strong>
        <small>{child.summary.total === 0
          ? 'Belum ada catatan kehadiran.'
          : `Hadir ${child.summary.present} dari ${child.summary.total} catatan terbaru${child.summary.sick + child.summary.excused + child.summary.absent > 0 ? ` · sakit ${child.summary.sick}, izin ${child.summary.excused}, alpa ${child.summary.absent}` : ''}`}</small>
      </div>
    </li>)}
  </ul>
}
