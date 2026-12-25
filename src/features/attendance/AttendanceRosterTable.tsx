import { attendanceLabels, type AttendanceDraft, type AttendanceRecord } from './attendance-model'

type Props = {
  heldOn?: string
  records: AttendanceRecord[]
  draft: AttendanceDraft
  canWrite: boolean
  locked: boolean
  onDraft: (draft: AttendanceDraft) => void
}

export function AttendanceRosterTable({ heldOn, records, draft, canWrite, locked, onDraft }: Props) {
  const statusOf = (record: AttendanceRecord) => draft[record.id]?.status ?? record.status ?? ''
  const patch = (record: AttendanceRecord, change: { status?: string; reason?: string }) => onDraft({
    ...draft, [record.id]: { status: statusOf(record), reason: draft[record.id]?.reason ?? '', ...change, revision: record.revision },
  })
  return <div className="table-scroll" role="region" aria-label="Tabel daftar hadir yang dapat digeser" tabIndex={0}><table>
    <caption>Daftar hadir {heldOn}</caption>
    <thead><tr><th scope="col">Kode</th><th scope="col">Nama siswa</th><th scope="col">Status</th>{canWrite && <th scope="col">Alasan koreksi</th>}</tr></thead>
    <tbody>{records.map(record => <tr key={record.id}>
      <td>{record.student_code}</td>
      <td>{record.student_name}</td>
      <td>{canWrite ? <>
        <label className="sr-only" htmlFor={`status-${record.id}`}>Status {record.student_name}</label>
        <select id={`status-${record.id}`} disabled={locked} value={statusOf(record)} onChange={event => patch(record, { status: event.target.value })}>
          <option value="" disabled={record.status !== null}>Belum diisi</option>
          {Object.entries(attendanceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </> : record.status ? attendanceLabels[record.status] : 'Belum diisi'}</td>
      {canWrite && <td>{record.status !== null && statusOf(record) !== record.status ? <>
        <label className="sr-only" htmlFor={`reason-${record.id}`}>Alasan koreksi {record.student_name}</label>
        <input id={`reason-${record.id}`} minLength={5} maxLength={300} disabled={locked} value={draft[record.id]?.reason ?? ''} onChange={event => patch(record, { reason: event.target.value })}/>
      </> : '-'}</td>}
    </tr>)}</tbody>
  </table></div>
}
