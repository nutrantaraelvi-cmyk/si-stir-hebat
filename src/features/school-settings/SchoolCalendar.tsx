import { useCallback, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useOwnRole } from '../../components/auth/use-own-role'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { SCHOOL } from '../../config/school'
import { supabase } from '../../lib/supabase'
import { schoolToday } from '../../utils/date'
import { canManageSchoolSettings, canReadSchoolCalendar } from '../../utils/permissions'
import { CalendarEventForm } from './CalendarEventForm'
import { CALENDAR_LIMIT, daftarAgenda, hapusAgenda } from './calendar-api'
import { calendarKindLabels, calendarKindTones, eventDateLabel, monthLabel, shiftMonth, type CalendarEvent } from './calendar-model'
import { pesanGalat, useLoaded } from './use-loaded'
import '../../styles/features/school-settings/SchoolSettings.css'

export function SchoolCalendar() {
  const [attempt, setAttempt] = useState(0)
  const role = useOwnRole(attempt)
  if (role.state === 'loading') return <section className="workspace"><LoadingState /></section>
  if (role.state === 'error') return <section className="workspace"><ErrorNotice onRetry={() => setAttempt(value => value + 1)}>Peran akun belum dapat dimuat.</ErrorNotice></section>
  if (!canReadSchoolCalendar(role.role)) return <section className="workspace settings-page">
    <PageHeader title="Kalender sekolah" />
    <EmptyState>Peran sekolah Anda belum ditetapkan. Hubungi administrator untuk melihat kalender.</EmptyState>
  </section>
  return <CalendarMonth canManage={canManageSchoolSettings(role.role)} />
}

function CalendarMonth({ canManage }: { canManage: boolean }) {
  const today = schoolToday()
  const [month, setMonth] = useState(() => today.slice(0, 7))
  const load = useCallback((client: SupabaseClient, signal: AbortSignal) => daftarAgenda(client, month, signal), [month])
  const { value, reload } = useLoaded(load)
  const [editing, setEditing] = useState<CalendarEvent | 'new' | null>(null)
  const [removing, setRemoving] = useState<CalendarEvent | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const formOpen = editing !== null

  function show(next: string) { setMonth(next); setMessage(''); setError('') }
  function edit(target: CalendarEvent | 'new') { setEditing(target); setMessage(''); setError('') }

  function saved(savedMonth: string) {
    setEditing(null)
    setMessage(`Agenda tersimpan di ${monthLabel(savedMonth)}.`)
    if (savedMonth === month) reload()
    else setMonth(savedMonth)
  }

  async function remove(event: CalendarEvent) {
    if (!supabase) return
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await hapusAgenda(supabase, event.id)
      setMessage(`Agenda "${event.title}" dihapus.`)
    } catch (failure) { setError(pesanGalat(failure)) }
    finally { setBusy(false); setRemoving(null); reload() }
  }

  return <section className="workspace settings-page">
    <PageHeader title="Kalender sekolah" description={`Hari besar, libur, dan kegiatan ${SCHOOL.name}.`}
      actions={canManage && !formOpen ? <button className="button" type="button" onClick={() => edit('new')}>Tambah agenda</button> : undefined} />
    {message && <p className="settings-success" role="status">{message}</p>}
    {error && <ErrorNotice>{error}</ErrorNotice>}
    {canManage && editing && <CalendarEventForm key={editing === 'new' ? 'new' : editing.id} event={editing === 'new' ? null : editing}
      defaultDate={today.startsWith(month) ? today : `${month}-01`} onSaved={saved} onCancel={() => setEditing(null)} />}
    <nav className="calendar-nav" aria-label="Pilih bulan">
      <button type="button" disabled={formOpen} onClick={() => show(shiftMonth(month, -1))}>Bulan sebelumnya</button>
      <h2 aria-live="polite">{monthLabel(month)}</h2>
      <button type="button" disabled={formOpen} onClick={() => show(shiftMonth(month, 1))}>Bulan berikutnya</button>
      {!today.startsWith(month) && <button type="button" disabled={formOpen} onClick={() => show(today.slice(0, 7))}>Bulan ini</button>}
    </nav>
    {value.state === 'loading' && <LoadingState>Memuat agenda…</LoadingState>}
    {value.state === 'error' && <ErrorNotice onRetry={reload}>Kalender belum dapat dimuat. Periksa koneksi lalu coba lagi.</ErrorNotice>}
    {value.state === 'ready' && value.data.items.length === 0 && <EmptyState>Belum ada agenda pada {monthLabel(month)}.</EmptyState>}
    {value.state === 'ready' && value.data.items.length > 0 && <ul className="settings-list" aria-label={`Agenda ${monthLabel(month)}`}>
      {value.data.items.map(event => <li key={event.id}>
        <div className="settings-item-copy">
          <p className="calendar-date">{eventDateLabel(event)}</p>
          <h3>{event.title}</h3>
          {event.description && <p className="calendar-description">{event.description}</p>}
        </div>
        <StatusBadge tone={calendarKindTones[event.kind]}>{calendarKindLabels[event.kind]}</StatusBadge>
        {canManage && <div className="settings-item-actions">
          <button className="text-button" type="button" disabled={formOpen || busy} onClick={() => edit(event)}>Ubah<span className="sr-only"> {event.title}</span></button>
          <button className="text-button" type="button" disabled={formOpen || busy} onClick={() => setRemoving(event)}>Hapus<span className="sr-only"> {event.title}</span></button>
        </div>}
      </li>)}
    </ul>}
    {value.state === 'ready' && value.data.truncated && <p className="help">Hanya {CALENDAR_LIMIT} agenda pertama yang ditampilkan.</p>}
    <ConfirmDialog open={removing !== null} title="Hapus agenda ini?" tone="danger" busy={busy} confirmLabel="Ya, hapus"
      description={removing ? `"${removing.title}" akan hilang dari kalender semua pengguna dan tidak dapat dikembalikan.` : ''}
      onConfirm={() => removing && void remove(removing)} onCancel={() => setRemoving(null)} />
  </section>
}
