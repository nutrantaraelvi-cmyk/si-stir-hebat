import type { FormEvent } from 'react'
import type { TeacherAttendance } from './api/teacher-attendance'
import { emptyDraft, formatDate, type CorrectionDraft } from './teacher-attendance-format'

type Props = {
  items: TeacherAttendance[]
  draft: CorrectionDraft | null
  busy: string
  onChange: (update: (current: CorrectionDraft | null) => CorrectionDraft) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

type Field = Exclude<keyof CorrectionDraft, 'request_id'>

export function TeacherCorrectionForm({ items, draft, busy, onChange, onSubmit }: Props) {
  const disabled = Boolean(busy)
  const patch = (field: Field) => (event: { target: { value: string } }) => {
    const value = event.target.value
    onChange(current => ({ ...(current ?? emptyDraft()), [field]: value }))
  }

  return <form className="announcement-editor" onSubmit={onSubmit}>
    <h2>Ajukan koreksi</h2>
    <label htmlFor="correction-day">Tanggal absensi</label>
    <select id="correction-day" value={draft?.attendance_on ?? ''} disabled={disabled} onChange={patch('attendance_on')}>
      <option value="">Pilih tanggal</option>
      {items.map(row => <option key={row.id} value={row.attendance_on}>{formatDate(row.attendance_on)}</option>)}
    </select>
    <label htmlFor="correction-in">Usulan jam masuk</label>
    <input id="correction-in" type="datetime-local" value={draft?.proposed_check_in_at ?? ''} disabled={disabled} onChange={patch('proposed_check_in_at')} />
    <label htmlFor="correction-out">Usulan jam keluar</label>
    <input id="correction-out" type="datetime-local" value={draft?.proposed_check_out_at ?? ''} disabled={disabled} onChange={patch('proposed_check_out_at')} />
    <label htmlFor="correction-reason">Alasan koreksi</label>
    <textarea id="correction-reason" rows={3} maxLength={1000} value={draft?.reason ?? ''} disabled={disabled} onChange={patch('reason')} placeholder="Contoh: lupa mencatat jam keluar setelah rapat." />
    <div className="button-row">
      <button className="button" type="submit" disabled={disabled}>{busy === 'correction' ? 'Mengajukan…' : draft ? 'Kirim ulang koreksi' : 'Ajukan koreksi'}</button>
    </div>
  </form>
}
