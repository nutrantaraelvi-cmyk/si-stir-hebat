import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../components/auth/auth-context'
import { useOwnRole } from '../../components/auth/use-own-role'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { supabase } from '../../lib/supabase'
import { canRequestDataChange, canReviewDataChanges } from '../../utils/permissions'
import {
  ajukanPerubahanData, batalkanPerubahanData, daftarPengajuanData, dataChangeErrorMessage, dataChangeFieldLabels,
  dataChangeStatusLabels, dataChangeStatusTones, isDataChangeField, tinjauPerubahanData, validateDataChange, validateReview,
  type DataChangeField, type DataChangeRequest,
} from './api'
import '../../styles/features/data-changes/DataChangeRequests.css'
import { SCHOOL_TIME_ZONE } from '../../utils/date'

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: SCHOOL_TIME_ZONE })
const formatDate = (value: string | null) => value ? dateFormat.format(new Date(value)) : ''

export function DataChangeRequests() {
  const { session } = useAuth()
  const role = useOwnRole()
  if (!session) return null
  if (role.state === 'loading') return <section className="workspace"><LoadingState /></section>
  if (role.state === 'error') return <section className="workspace"><ErrorNotice>Peran akun belum dapat dimuat.</ErrorNotice></section>
  if (canRequestDataChange(role.role)) return <StudentRequests key={session.user.id} userId={session.user.id} />
  if (canReviewDataChanges(role.role)) return <AdminReview />
  return <section className="workspace data-change-page">
    <PageHeader title="Perubahan data" />
    <EmptyState>Halaman ini untuk murid yang mengajukan perubahan data dan administrator yang meninjaunya.</EmptyState>
  </section>
}

function RequestSummary({ item, showStudent = false }: { item: DataChangeRequest; showStudent?: boolean }) {
  return <>
    <div className="data-change-card-head">
      <h2>{showStudent && item.student ? `${item.student.name} · ` : ''}{dataChangeFieldLabels[item.field]}</h2>
      <StatusBadge tone={dataChangeStatusTones[item.status]}>{dataChangeStatusLabels[item.status]}</StatusBadge>
    </div>
    <dl className="data-change-values">
      {showStudent && item.student?.code && <div><dt>Nomor murid</dt><dd><code>{item.student.code}</code></dd></div>}
      <div><dt>Data sekarang</dt><dd>{item.current_value || '—'}</dd></div>
      <div><dt>Diajukan menjadi</dt><dd><strong>{item.requested_value}</strong></dd></div>
      <div className="data-change-wide"><dt>Alasan</dt><dd>{item.reason}</dd></div>
    </dl>
    <p className="data-change-time">Diajukan <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
      {item.reviewed_at && <> · ditinjau <time dateTime={item.reviewed_at}>{formatDate(item.reviewed_at)}</time></>}</p>
    {item.review_note && <p className="data-change-note"><strong>Catatan admin:</strong> {item.review_note}</p>}
  </>
}

type ListState = { state: 'loading' } | { state: 'error' } | { state: 'ready'; items: DataChangeRequest[]; hasMore: boolean }

function StudentRequests({ userId }: { userId: string }) {
  const [own, setOwn] = useState<{ state: 'loading' } | { state: 'error' } | { state: 'ready'; student: { name: string; code: string } | null }>({ state: 'loading' })
  const [list, setList] = useState<ListState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [field, setField] = useState<DataChangeField>('name')
  const [requested, setRequested] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [cancelTarget, setCancelTarget] = useState<DataChangeRequest | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) { setOwn({ state: 'error' }); return }
    const controller = new AbortController()
    setList({ state: 'loading' })
    Promise.all([
      client.from('students').select('name,code').eq('profile_id', userId).eq('is_active', true).abortSignal(controller.signal).maybeSingle(),
      daftarPengajuanData(client, {}, controller.signal),
    ]).then(([student, requests]) => {
      if (controller.signal.aborted) return
      if (student.error) throw student.error
      setOwn({ state: 'ready', student: student.data })
      setList({ state: 'ready', ...requests })
    }).catch(() => {
      if (controller.signal.aborted) return
      setOwn(current => current.state === 'ready' ? current : { state: 'error' })
      setList({ state: 'error' })
    })
    return () => controller.abort()
  }, [userId, attempt])

  const reload = () => setAttempt(value => value + 1)
  const openFields = new Set(list.state === 'ready' ? list.items.filter(item => item.status === 'submitted').map(item => item.field) : [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || own.state !== 'ready' || !own.student) return
    setMessage('')
    const invalid = validateDataChange(field, requested, reason, own.student.name)
    if (invalid) { setError(invalid); return }
    if (openFields.has(field)) { setError(dataChangeErrorMessage({ code: '23505' })); return }
    const client = supabase
    if (!client) return
    setBusy(true)
    setError('')
    try {
      await ajukanPerubahanData(client, field, requested, reason)
      setRequested('')
      setReason('')
      setMessage('Pengajuanmu sudah terkirim. Admin sekolah akan memeriksanya.')
      reload()
    } catch (failure) { setError(dataChangeErrorMessage(failure)) }
    finally { setBusy(false) }
  }

  async function cancel() {
    const client = supabase
    if (!client || !cancelTarget) return
    setBusy(true)
    setError('')
    try {
      await batalkanPerubahanData(client, cancelTarget)
      setMessage('Pengajuan dibatalkan.')
      reload()
    } catch (failure) { setError(dataChangeErrorMessage(failure)) }
    finally { setBusy(false); setCancelTarget(null) }
  }

  if (own.state === 'loading') return <section className="workspace data-change-page"><PageHeader title="Ajukan perubahan data" /><LoadingState /></section>
  if (own.state === 'error') return <section className="workspace data-change-page"><PageHeader title="Ajukan perubahan data" /><ErrorNotice onRetry={reload}>Data belum dapat dimuat.</ErrorNotice></section>
  if (!own.student) return <section className="workspace data-change-page">
    <PageHeader title="Ajukan perubahan data" />
    <EmptyState>Akunmu belum terhubung dengan data murid. Minta bantuan wali kelas atau admin sekolah ya.</EmptyState>
  </section>

  const hint = field === 'name' ? `Nama sekarang: ${own.student.name}` : field === 'class' ? 'Tulis kelas yang benar, misalnya "Kelas 2B".' : 'Tulis data yang salah dan data yang benar.'
  return <section className="workspace data-change-page">
    <PageHeader eyebrow="Kartu muridku" title="Ajukan perubahan data" description="Ada data dirimu yang salah? Ceritakan di sini, nanti admin sekolah memeriksanya." />
    <form className="data-change-form" onSubmit={submit} noValidate>
      <label htmlFor="data-change-field">Data yang ingin diubah</label>
      <select id="data-change-field" value={field} disabled={busy} onChange={event => { if (isDataChangeField(event.target.value)) { setField(event.target.value); setError(''); setMessage('') } }}>
        {Object.entries(dataChangeFieldLabels).map(([value, label]) => <option key={value} value={value}>{label}{openFields.has(value as DataChangeField) ? ' (sedang diperiksa)' : ''}</option>)}
      </select>
      <label htmlFor="data-change-value">Data yang benar</label>
      <input id="data-change-value" aria-describedby="data-change-value-help" value={requested} maxLength={field === 'name' ? 120 : 300} disabled={busy} onChange={event => { setRequested(event.target.value); setMessage('') }} />
      <small id="data-change-value-help">{hint}</small>
      <label htmlFor="data-change-reason">Alasan</label>
      <textarea id="data-change-reason" aria-describedby="data-change-reason-help" rows={3} value={reason} maxLength={500} disabled={busy} onChange={event => { setReason(event.target.value); setMessage('') }} />
      <small id="data-change-reason-help">Contoh: "Nama di akta kelahiran memakai huruf h."</small>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="data-change-success" role="status">{message}</p>}
      <button className="button" type="submit" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim pengajuan'}</button>
    </form>

    <h2 className="data-change-list-title">Pengajuanku</h2>
    {list.state === 'loading' && <LoadingState />}
    {list.state === 'error' && <ErrorNotice onRetry={reload}>Daftar pengajuan belum dapat dimuat.</ErrorNotice>}
    {list.state === 'ready' && list.items.length === 0 && <EmptyState>Kamu belum pernah mengajukan perubahan data.</EmptyState>}
    {list.state === 'ready' && list.items.length > 0 && <ul className="data-change-list">
      {list.items.map(item => <li key={item.id} className="data-change-card">
        <RequestSummary item={item} />
        {item.status === 'submitted' && <button className="text-button" type="button" disabled={busy} onClick={() => setCancelTarget(item)}>Batalkan pengajuan</button>}
      </li>)}
    </ul>}
    <p className="data-change-back"><Link to="/akun">Kembali ke profil</Link></p>
    <ConfirmDialog open={cancelTarget !== null} title="Batalkan pengajuan?" busy={busy}
      description={cancelTarget ? `Pengajuan perubahan ${dataChangeFieldLabels[cancelTarget.field].toLocaleLowerCase('id-ID')} tidak akan diperiksa admin.` : ''}
      confirmLabel="Ya, batalkan" cancelLabel="Tidak" tone="danger" onConfirm={() => void cancel()} onCancel={() => setCancelTarget(null)} />
  </section>
}

function AdminReview() {
  const [openOnly, setOpenOnly] = useState(true)
  const [list, setList] = useState<ListState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const [approveTarget, setApproveTarget] = useState<DataChangeRequest | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) { setList({ state: 'error' }); return }
    const controller = new AbortController()
    setList({ state: 'loading' })
    daftarPengajuanData(client, { withStudent: true, openOnly }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setList({ state: 'ready', ...result }) })
      .catch(() => { if (!controller.signal.aborted) setList({ state: 'error' }) })
    return () => controller.abort()
  }, [openOnly, attempt])

  const reload = () => setAttempt(value => value + 1)

  async function review(item: DataChangeRequest, decision: 'approved' | 'rejected') {
    const note = notes[item.id] ?? ''
    const invalid = validateReview(decision, note)
    if (invalid) { setErrors(current => ({ ...current, [item.id]: invalid })); return }
    const client = supabase
    if (!client) return
    setBusyId(item.id)
    setErrors(current => ({ ...current, [item.id]: '' }))
    setMessage('')
    try {
      await tinjauPerubahanData(client, item, decision, note)
      setMessage(decision === 'approved'
        ? item.field === 'name' ? 'Pengajuan disetujui dan nama murid sudah diperbarui.' : 'Pengajuan disetujui. Ubah datanya di Data Sekolah bila perlu.'
        : 'Pengajuan ditolak dan murid akan menerima catatan Anda.')
      reload()
    } catch (failure) { setErrors(current => ({ ...current, [item.id]: dataChangeErrorMessage(failure) })) }
    finally { setBusyId(''); setApproveTarget(null) }
  }

  return <section className="workspace data-change-page">
    <PageHeader eyebrow="Kelola sekolah" title="Perubahan data murid" description="Tinjau pengajuan murid. Persetujuan nama langsung memperbarui registri murid; kelas dan data lain diubah di Data Sekolah." />
    <div className="data-change-filter" role="group" aria-label="Saring pengajuan">
      <button type="button" className={openOnly ? 'button' : 'button secondary'} aria-pressed={openOnly} onClick={() => setOpenOnly(true)}>Menunggu</button>
      <button type="button" className={!openOnly ? 'button' : 'button secondary'} aria-pressed={!openOnly} onClick={() => setOpenOnly(false)}>Semua riwayat</button>
    </div>
    {message && <p className="data-change-success" role="status">{message}</p>}
    {list.state === 'loading' && <LoadingState />}
    {list.state === 'error' && <ErrorNotice onRetry={reload}>Daftar pengajuan belum dapat dimuat.</ErrorNotice>}
    {list.state === 'ready' && list.items.length === 0 && <EmptyState>{openOnly ? 'Tidak ada pengajuan yang menunggu.' : 'Belum ada pengajuan perubahan data.'}</EmptyState>}
    {list.state === 'ready' && list.items.length > 0 && <ul className="data-change-list">
      {list.items.map(item => <li key={item.id} className="data-change-card">
        <RequestSummary item={item} showStudent />
        {item.status === 'submitted' && <div className="data-change-review">
          <label htmlFor={`note-${item.id}`}>Catatan untuk murid</label>
          <textarea id={`note-${item.id}`} rows={2} maxLength={500} value={notes[item.id] ?? ''} disabled={busyId === item.id}
            aria-describedby={`note-help-${item.id}`} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} />
          <small id={`note-help-${item.id}`}>Wajib diisi bila menolak (minimal 5 karakter).</small>
          {item.field !== 'name' && <small>Persetujuan tidak mengubah data otomatis. Perbarui di <Link to="/sekolah">Data Sekolah</Link>.</small>}
          {errors[item.id] && <p className="error" role="alert">{errors[item.id]}</p>}
          <div className="data-change-actions">
            <button className="button" type="button" disabled={busyId === item.id}
              onClick={() => item.field === 'name' ? setApproveTarget(item) : void review(item, 'approved')}>Setujui</button>
            <button className="button secondary" type="button" disabled={busyId === item.id} onClick={() => void review(item, 'rejected')}>Tolak</button>
          </div>
        </div>}
      </li>)}
    </ul>}
    {list.state === 'ready' && list.hasMore && <p className="help">Menampilkan 25 pengajuan. Selesaikan yang menunggu untuk melihat sisanya.</p>}
    <ConfirmDialog open={approveTarget !== null} title="Ganti nama murid?" busy={busyId !== ''}
      description={approveTarget ? `Nama di registri akan diganti dari "${approveTarget.current_value}" menjadi "${approveTarget.requested_value}".` : ''}
      confirmLabel="Setujui dan ganti nama" onConfirm={() => approveTarget && void review(approveTarget, 'approved')} onCancel={() => setApproveTarget(null)} />
  </section>
}
