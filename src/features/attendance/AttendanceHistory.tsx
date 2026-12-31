import { EmptyState } from '../../components/ui/Feedback'
import { attendanceLabels, type AttendanceRecord } from './attendance-model'
import { formatSchoolDateTime } from '../../utils/date'

export type AttendanceHistoryItem = { id: string; record_id: string; old_status: keyof typeof attendanceLabels | null; new_status: keyof typeof attendanceLabels; reason: string; created_at: string }

export function AttendanceHistory({ history, records, truncated }: { history: AttendanceHistoryItem[]; records: AttendanceRecord[]; truncated: boolean }) {
  return <section>
    <h2>Riwayat pencatatan dan koreksi</h2>
    <p className="help">Menampilkan paling banyak 200 perubahan terbaru. Pelaku dan waktu dicatat otomatis.</p>
    {truncated && <p className="status" role="status">Riwayat dipotong pada 200 perubahan terbaru; perubahan yang lebih lama tidak dimuat di sini.</p>}
    {!history.length ? <EmptyState>Belum ada riwayat pencatatan.</EmptyState> : <ul className="attendance-history">{history.map(item => <li key={item.id}>
      <strong>{records.find(record => record.id === item.record_id)?.student_name ?? 'Siswa'}</strong>
      <span>{item.old_status ? attendanceLabels[item.old_status] : 'Belum diisi'} → {attendanceLabels[item.new_status]}</span>
      <time dateTime={item.created_at}>{formatSchoolDateTime(item.created_at)}</time>
      {item.reason && <p>{item.reason}</p>}
    </li>)}</ul>}
  </section>
}
