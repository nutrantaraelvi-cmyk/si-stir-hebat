import type { FormEvent } from 'react'
import type { TeacherAttendance } from './api/teacher-attendance'
import { schoolToday } from '../../utils/date'
import { emptyDraft, formatTime, type CorrectionDraft } from './teacher-attendance-format'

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
  const recorded = items.find(row => row.attendance_on === draft?.attendance_on)
  const patch = (field: Field) => (event: { target: { value: string } }) => {
    const value = event.target.value
    onChange(current => ({ ...(current ?? emptyDraft()), [field]: value }))
  }

  return <form className="announcement-editor" onSubmit={onSubmit}>
    <h2>Ajukan koreksi</h2>
    <label htmlFor="correction-day">Tanggal absensi</label>
    <input id="correction-day" type="date" required max={schoolToday()} aria-describedby="correction-recorded" value={draft?.attendance_on ?? ''} disabled={disabled} onChange={patch('attendance_on')} />
    <p className="help" id="correction-recorded">{recorded
      ? `Tercatat masuk ${formatTime(recorded.check_in_at)}, keluar ${formatTime(recorded.check_out_at)}. Kosongkan jam yang tidak perlu diubah.`
      : 'Bila lupa absen masuk pada tanggal itu, isi jam masuknya. Bila sudah tercatat, isi hanya jam yang perlu diubah.'}</p>
    <label htmlFor="correction-in">Usulan jam masuk</label>
    <input id="correction-in" type="time" aria-describedby="correction-recorded" value={draft?.check_in ?? ''} disabled={disabled} onChange={patch('check_in')} />
    <label htmlFor="correction-out">Usulan jam keluar</label>
    <input id="correction-out" type="time" aria-describedby="correction-recorded" value={draft?.check_out ?? ''} disabled={disabled} onChange={patch('check_out')} />
    <label htmlFor="correction-reason">Alasan koreksi</label>
    <textarea id="correction-reason" rows={3} maxLength={1000} value={draft?.reason ?? ''} disabled={disabled} onChange={patch('reason')} placeholder="Contoh: lupa mencatat jam keluar setelah rapat." />
    <div className="button-row">
      <button className="button" type="submit" disabled={disabled}>{busy === 'correction' ? 'Mengajukan…' : draft ? 'Kirim ulang koreksi' : 'Ajukan koreksi'}</button>
    </div>
  </form>
}
