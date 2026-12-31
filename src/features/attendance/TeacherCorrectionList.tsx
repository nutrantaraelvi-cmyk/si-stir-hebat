import { EmptyState } from '../../components/ui/Feedback'
import { TruncationNotice } from '../../components/ui/TruncationNotice'
import { isPrincipal, isTeacher } from '../../utils/permissions'
import type { TeacherAttendanceCorrection } from './api/teacher-attendance'
import { formatDate, formatMoment, formatTime, statusLabels, unknownTeacher, type CorrectionStatus } from './teacher-attendance-format'

type Props = {
  role: string
  corrections: TeacherAttendanceCorrection[]
  names: Record<string, string>
  hasMore: boolean
  status: CorrectionStatus
  page: number
  busy: string
  notes: Record<string, string>
  onStatus: (status: CorrectionStatus) => void
  onPage: (page: number) => void
  onNote: (id: string, value: string) => void
  onReview: (item: TeacherAttendanceCorrection, decision: 'approved' | 'rejected') => void
}

export function TeacherCorrectionList({ role, corrections, names, hasMore, status, page, busy, notes, onStatus, onPage, onNote, onReview }: Props) {
  const disabled = Boolean(busy)
  return <section aria-labelledby="teacher-corrections">
    <h2 id="teacher-corrections">{isTeacher(role) ? 'Koreksi saya' : 'Koreksi masuk'}</h2>
    <label htmlFor="correction-status">Saring status koreksi</label>
    <select id="correction-status" value={status} disabled={disabled} onChange={event => onStatus(event.target.value as CorrectionStatus)}>
      <option value="pending">Menunggu persetujuan</option>
      <option value="approved">Disetujui</option>
      <option value="rejected">Ditolak</option>
    </select>
    {corrections.length === 0
      ? <EmptyState>{page > 0 ? 'Tidak ada koreksi pada halaman ini.' : 'Belum ada koreksi dengan status ini.'}</EmptyState>
      : <div className="announcement-list">{corrections.map(item => <article className="announcement" key={item.id}>
        <div className="announcement-meta">
          <time dateTime={item.attendance_on}>{formatDate(item.attendance_on)}</time>
          <span className="badge">{statusLabels[item.status]}</span>
        </div>
        {!isTeacher(role) && <h3>{names[item.requester_profile_id] ?? unknownTeacher}</h3>}
        <p className="announcement-body">{item.reason}</p>
        {item.status === 'pending' && <p className="help">{item.teacher_attendance ? `Tercatat masuk ${formatTime(item.teacher_attendance.check_in_at)}, keluar ${formatTime(item.teacher_attendance.check_out_at)}.` : 'Belum ada catatan absensi saat koreksi diajukan. Menyetujui koreksi ini membuat catatannya.'}</p>}
        <p className="help">Usulan masuk {item.proposed_check_in_at ? formatTime(item.proposed_check_in_at) : 'tetap'}, keluar {item.proposed_check_out_at ? formatTime(item.proposed_check_out_at) : item.attendance_id ? 'tetap' : 'kosong'}. Diajukan {formatMoment(item.created_at)}.{item.review_note ? ` Catatan kepala sekolah: ${item.review_note}` : ''}</p>
        {isPrincipal(role) && item.status === 'pending' && <div className="announcement-editor">
          <label htmlFor={`correction-note-${item.id}`}>Catatan keputusan untuk koreksi ini</label>
          <p className="help" id={`correction-note-help-${item.id}`}>Wajib diisi minimal 5 karakter bila koreksi ditolak.</p>
          <textarea id={`correction-note-${item.id}`} aria-describedby={`correction-note-help-${item.id}`} rows={2} maxLength={1000} value={notes[item.id] ?? ''} disabled={disabled} onChange={event => onNote(item.id, event.target.value)} />
          <div className="button-row">
            <button className="button" type="button" disabled={disabled} onClick={() => onReview(item, 'approved')}>{busy === `review:${item.id}` ? 'Menyimpan…' : 'Setujui koreksi'}</button>
            <button className="button secondary" type="button" disabled={disabled} onClick={() => onReview(item, 'rejected')}>Tolak koreksi</button>
          </div>
        </div>}
      </article>)}</div>}
    <TruncationNotice hasMore={hasMore}/>
    <nav className="pagination" aria-label="Halaman koreksi absensi guru">
      <button className="text-button" type="button" disabled={page === 0 || disabled} onClick={() => onPage(page - 1)}>Sebelumnya</button>
      <span aria-live="polite">Halaman {page + 1}</span>
      <button className="text-button" type="button" disabled={!hasMore || disabled} onClick={() => onPage(page + 1)}>Berikutnya</button>
    </nav>
  </section>
}
