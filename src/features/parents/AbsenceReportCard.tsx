import { absenceKindLabels, isAbsenceKind, type AbsenceKind, type GuardianAbsenceReport } from './api/absence-reports'
import { Attachments, absenceFiles } from '../../components/ui/Attachments'

export const statusLabels: Record<GuardianAbsenceReport['status'], string> = {
  submitted: 'Menunggu pemeriksaan guru',
  confirmed: 'Dikonfirmasi',
  rejected: 'Ditolak',
}

type Props = {
  item: GuardianAbsenceReport
  studentName?: string
  canReview: boolean
  canAttach: boolean
  note: string
  reviewing: string
  kind: AbsenceKind
  onKind: (value: AbsenceKind) => void
  onNote: (value: string) => void
  onReview: (decision: 'confirmed' | 'rejected') => void
}

export function AbsenceReportCard({ item, studentName, canReview, canAttach, note, reviewing, kind, onKind, onNote, onReview }: Props) {
  return <article className="announcement">
          <div className="announcement-meta">
            <time dateTime={item.report_date}>{new Date(`${item.report_date}T00:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' })}</time>
            {isAbsenceKind(item.absence_kind) && <span className="badge">{absenceKindLabels[item.absence_kind]}</span>}
            <span className="badge">{statusLabels[item.status]}</span>
          </div>
          <h3>{studentName ?? 'Murid terhubung'}</h3>
          <p className="announcement-body">{item.reason}</p>
          {item.teacher_note && <p className="help">Catatan guru: {item.teacher_note}</p>}
          <Attachments bucket={absenceFiles} ownerId={item.id} editable={canAttach && item.status === 'submitted'} label="Lampiran bukti" />
          {canReview && item.status === 'submitted' && <div className="announcement-editor">
            <label htmlFor={`kind-${item.id}`}>Catat sebagai</label>
            <select id={`kind-${item.id}`} value={kind} onChange={event => { if (isAbsenceKind(event.target.value)) onKind(event.target.value) }} disabled={Boolean(reviewing)}>
              {(Object.keys(absenceKindLabels) as AbsenceKind[]).map(value => <option key={value} value={value}>{absenceKindLabels[value]}</option>)}
            </select>
            <p className="help">Konfirmasi mengisi absensi sesuai pilihan ini. Laporan wali tidak pernah dicatat Alpa.</p>
            <label htmlFor={`note-${item.id}`}>Catatan pemeriksa untuk {studentName ?? 'murid ini'}</label>
            <textarea id={`note-${item.id}`} rows={3} maxLength={1000} value={note} onChange={event => onNote(event.target.value)} disabled={Boolean(reviewing)} />
            <div className="button-row">
              <button className="button" type="button" disabled={Boolean(reviewing)} onClick={() => onReview('confirmed')}>{reviewing === item.id ? 'Menyimpan…' : 'Konfirmasi laporan'}</button>
              <button className="button secondary" type="button" disabled={Boolean(reviewing)} onClick={() => onReview('rejected')}>Tolak laporan</button>
            </div>
          </div>}
  </article>
}
