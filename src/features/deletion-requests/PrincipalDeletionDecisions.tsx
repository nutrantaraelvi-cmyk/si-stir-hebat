import { useState } from 'react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { PageHeader } from '../../components/ui/PageHeader'
import { supabase } from '../../lib/supabase'
import { deletionRequestErrorMessage, putuskanPermintaanPenghapusan, validateDecisionNote, type DeletionFilter, type DeletionRequest } from './api'
import { DeletionFilterButtons, DeletionRequestCard } from './DeletionRequestCard'
import { useDeletionList } from './use-deletion-list'

const OPEN_STATUSES = ['pending' as const]

/** Kepala sekolah memutuskan permintaan; pelaksanaan tetap di admin. */
export function PrincipalDeletionDecisions() {
  const [filter, setFilter] = useState<DeletionFilter>('open')
  const { list, reload } = useDeletionList(filter, OPEN_STATUSES)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState('')
  const [approveTarget, setApproveTarget] = useState<DeletionRequest | null>(null)

  const setError = (id: string, text: string) => setErrors(current => ({ ...current, [id]: text }))

  function requestDecision(item: DeletionRequest, approved: boolean) {
    const invalid = validateDecisionNote(notes[item.id] ?? '')
    if (invalid) { setError(item.id, invalid); return }
    if (approved) { setApproveTarget(item); return }
    void decide(item, false)
  }

  async function decide(item: DeletionRequest, approved: boolean) {
    const client = supabase
    if (!client) return
    setBusyId(item.id)
    setError(item.id, '')
    setMessage('')
    try {
      await putuskanPermintaanPenghapusan(client, item.id, approved, notes[item.id] ?? '')
      setMessage(approved ? 'Permintaan disetujui. Admin akan diberi tahu untuk melaksanakannya.' : 'Permintaan ditolak. Admin akan menerima catatan Bapak/Ibu.')
      reload()
    } catch (failure) { setError(item.id, deletionRequestErrorMessage(failure)) }
    finally { setBusyId(''); setApproveTarget(null) }
  }

  return <section className="workspace deletion-page">
    <PageHeader eyebrow="Keputusan kepala sekolah" title="Permintaan penghapusan data"
      description="Admin mencatat permintaan dari wali atau pihak lain. Bapak/Ibu memutuskan, lalu admin melaksanakan sesuai prosedur retensi dan mencatatnya di sini." />
    <DeletionFilterButtons filter={filter} openLabel="Menunggu keputusan" onChange={setFilter} />
    {message && <p className="deletion-success" role="status">{message}</p>}
    {list.state === 'loading' && <LoadingState />}
    {list.state === 'error' && <ErrorNotice onRetry={reload}>Daftar permintaan belum dapat dimuat.</ErrorNotice>}
    {list.state === 'ready' && list.items.length === 0 && <EmptyState>{filter === 'open' ? 'Tidak ada permintaan yang menunggu keputusan.' : 'Belum ada permintaan penghapusan data.'}</EmptyState>}
    {list.state === 'ready' && list.items.length > 0 && <ul className="deletion-list">
      {list.items.map(item => <DeletionRequestCard key={item.id} item={item}>
        {item.status === 'pending' && <div className="deletion-review">
          <label htmlFor={`decision-${item.id}`}>Catatan keputusan</label>
          <textarea id={`decision-${item.id}`} rows={2} maxLength={2000} value={notes[item.id] ?? ''} disabled={busyId === item.id}
            aria-describedby={`decision-help-${item.id}`} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} />
          <small id={`decision-help-${item.id}`}>Wajib diisi untuk setuju maupun tolak (minimal 3 karakter). Catatan terbaca oleh admin.</small>
          {errors[item.id] && <p className="error" role="alert">{errors[item.id]}</p>}
          <div className="deletion-actions">
            <button className="button" type="button" disabled={busyId === item.id} onClick={() => requestDecision(item, true)}>Setujui</button>
            <button className="button secondary" type="button" disabled={busyId === item.id} onClick={() => requestDecision(item, false)}>Tolak</button>
          </div>
        </div>}
      </DeletionRequestCard>)}
    </ul>}
    {list.state === 'ready' && list.hasMore && <p className="help">Menampilkan 25 permintaan. Selesaikan yang menunggu untuk melihat sisanya.</p>}
    <ConfirmDialog open={approveTarget !== null} title="Setujui penghapusan data?" busy={busyId !== ''} tone="danger"
      description="Keputusan tidak dapat diubah. Setelah disetujui, admin akan menghapus data tersebut sesuai prosedur retensi."
      confirmLabel="Ya, setujui" onConfirm={() => approveTarget && void decide(approveTarget, true)} onCancel={() => setApproveTarget(null)} />
  </section>
}
