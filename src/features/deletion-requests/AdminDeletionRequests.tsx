import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { supabase } from '../../lib/supabase'
import {
  buatPermintaanPenghapusan, catatPelaksanaanPenghapusan, deletionRequestErrorMessage, deletionSubjectLabels,
  validateDeletionRequest, validateExecutionNote, type DeletionFilter, type DeletionRequest,
} from './api'
import { DeletionFilterButtons, DeletionRequestCard } from './DeletionRequestCard'
import { useDeletionList } from './use-deletion-list'

const OPEN_STATUSES = ['pending' as const, 'approved' as const]
const emptyForm = { requesterName: '', subjectType: 'student', subjectDescription: '', reason: '' }

/** Admin mencatat permintaan dan pelaksanaannya; tidak bisa memutuskan. */
export function AdminDeletionRequests() {
  const [filter, setFilter] = useState<DeletionFilter>('open')
  const { list, reload } = useDeletionList(filter, OPEN_STATUSES)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const [executeTarget, setExecuteTarget] = useState<DeletionRequest | null>(null)

  const update = (key: keyof typeof emptyForm, value: string) => { setForm(current => ({ ...current, [key]: value })); setMessage('') }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const invalid = validateDeletionRequest(form)
    if (invalid) { setFormError(invalid); return }
    const client = supabase
    if (!client) return
    setSubmitting(true)
    setFormError('')
    try {
      await buatPermintaanPenghapusan(client, form)
      setForm(emptyForm)
      setMessage('Permintaan tercatat. Kepala sekolah akan diberi tahu untuk memutuskan.')
      reload()
    } catch (failure) { setFormError(deletionRequestErrorMessage(failure)) }
    finally { setSubmitting(false) }
  }

  function requestExecute(item: DeletionRequest) {
    const invalid = validateExecutionNote(notes[item.id] ?? '')
    if (invalid) { setErrors(current => ({ ...current, [item.id]: invalid })); return }
    setExecuteTarget(item)
  }

  async function execute(item: DeletionRequest) {
    const client = supabase
    if (!client) return
    setBusyId(item.id)
    setErrors(current => ({ ...current, [item.id]: '' }))
    setMessage('')
    try {
      await catatPelaksanaanPenghapusan(client, item.id, notes[item.id] ?? '')
      setMessage('Pelaksanaan penghapusan tercatat.')
      reload()
    } catch (failure) { setErrors(current => ({ ...current, [item.id]: deletionRequestErrorMessage(failure) })) }
    finally { setBusyId(''); setExecuteTarget(null) }
  }

  return <section className="workspace deletion-page">
    <PageHeader eyebrow="Kelola sekolah" title="Permintaan penghapusan data"
      description="Catat permintaan penghapusan dari wali atau pihak lain. Kepala sekolah yang memutuskan. Setelah disetujui, hapus data sesuai prosedur retensi lalu catat pelaksanaannya." />
    <form className="deletion-form" onSubmit={submit} noValidate aria-labelledby="deletion-form-title">
      <h2 id="deletion-form-title">Catat permintaan baru</h2>
      <label htmlFor="deletion-requester">Nama pemohon</label>
      <input id="deletion-requester" value={form.requesterName} maxLength={160} disabled={submitting} onChange={event => update('requesterName', event.target.value)} />
      <label htmlFor="deletion-subject-type">Jenis data</label>
      <select id="deletion-subject-type" value={form.subjectType} disabled={submitting} onChange={event => update('subjectType', event.target.value)}>
        {Object.entries(deletionSubjectLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label htmlFor="deletion-subject">Data yang diminta dihapus</label>
      <textarea id="deletion-subject" rows={2} maxLength={1000} value={form.subjectDescription} disabled={submitting} aria-describedby="deletion-subject-help" onChange={event => update('subjectDescription', event.target.value)} />
      <small id="deletion-subject-help">Sebutkan data dan pemiliknya secukupnya agar bisa ditemukan, tanpa menyalin data sensitif.</small>
      <label htmlFor="deletion-reason">Alasan</label>
      <textarea id="deletion-reason" rows={3} maxLength={2000} value={form.reason} disabled={submitting} onChange={event => update('reason', event.target.value)} />
      {formError && <p className="error" role="alert">{formError}</p>}
      <button className="button" type="submit" disabled={submitting}>{submitting ? 'Menyimpan…' : 'Catat permintaan'}</button>
    </form>

    <DeletionFilterButtons filter={filter} openLabel="Perlu tindakan" onChange={setFilter} />
    {message && <p className="deletion-success" role="status">{message}</p>}
    {list.state === 'loading' && <LoadingState />}
    {list.state === 'error' && <ErrorNotice onRetry={reload}>Daftar permintaan belum dapat dimuat.</ErrorNotice>}
    {list.state === 'ready' && list.items.length === 0 && <EmptyState>{filter === 'open' ? 'Tidak ada permintaan yang menunggu keputusan atau pelaksanaan.' : 'Belum ada permintaan penghapusan data.'}</EmptyState>}
    {list.state === 'ready' && list.items.length > 0 && <ul className="deletion-list">
      {list.items.map(item => <DeletionRequestCard key={item.id} item={item}>
        {item.status === 'pending' && <p className="help">Menunggu keputusan kepala sekolah.</p>}
        {item.status === 'approved' && <div className="deletion-review">
          <label htmlFor={`execution-${item.id}`}>Catatan pelaksanaan</label>
          <textarea id={`execution-${item.id}`} rows={2} maxLength={2000} value={notes[item.id] ?? ''} disabled={busyId === item.id}
            aria-describedby={`execution-help-${item.id}`} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} />
          <small id={`execution-help-${item.id}`}>Tulis apa yang dihapus dan kapan (minimal 3 karakter). Aplikasi tidak menghapus data otomatis.</small>
          {errors[item.id] && <p className="error" role="alert">{errors[item.id]}</p>}
          <div className="deletion-actions">
            <button className="button" type="button" disabled={busyId === item.id} onClick={() => requestExecute(item)}>Catat pelaksanaan</button>
          </div>
        </div>}
      </DeletionRequestCard>)}
    </ul>}
    {list.state === 'ready' && list.hasMore && <p className="help">Menampilkan 25 permintaan. Selesaikan yang perlu tindakan untuk melihat sisanya.</p>}
    <ConfirmDialog open={executeTarget !== null} title="Catat pelaksanaan penghapusan?" busy={busyId !== ''}
      description="Pastikan data sudah benar-benar dihapus sesuai prosedur retensi. Catatan ini tidak dapat diubah."
      confirmLabel="Ya, catat" onConfirm={() => executeTarget && void execute(executeTarget)} onCancel={() => setExecuteTarget(null)} />
  </section>
}
