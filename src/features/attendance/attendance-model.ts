export const attendanceLabels = { present: 'Hadir', sick: 'Sakit', excused: 'Izin', absent: 'Alpa' } as const
export type AttendanceStatus = keyof typeof attendanceLabels
export type AttendanceRecord = { id: string; session_id: string; student_code: string; student_name: string; status: AttendanceStatus | null; revision: number; updated_by: string | null }
export type SavedMark = Pick<AttendanceRecord, 'status' | 'revision'>
/** `revision` adalah revisi catatan yang dilihat guru saat menandai. */
export type AttendanceDraft = Record<string, { status: string; reason: string; revision: number }>
export type AttendanceChange = { id: string; status: AttendanceStatus; revision: number; reason: string }

// Re-ekspor sampai impor tes dipindah ke src/utils/date.ts (berkas tes milik Codex).
export { schoolToday } from '../../utils/date.ts'

export function attendanceSummary(records: AttendanceRecord[]) {
  const counts = { present: 0, sick: 0, excused: 0, absent: 0, unmarked: 0 }
  for (const record of records) counts[record.status ?? 'unmarked']++
  return counts
}

/** Tanda yang masih berbeda dari data tersimpan. */
export function unsavedMarks(records: AttendanceRecord[], draft: AttendanceDraft): AttendanceDraft {
  return Object.fromEntries(records.flatMap(record => {
    const entry = draft[record.id]
    return entry && entry.status !== (record.status ?? '') ? [[record.id, entry]] : []
  }))
}

/**
 * Tanda yang tetap berlaku setelah daftar dimuat ulang. Catatan yang sementara itu diubah orang
 * lain tidak boleh tertimpa diam-diam: tandanya dilepas dan ID-nya masuk `overtaken`.
 */
export function keepMarks(records: AttendanceRecord[], draft: AttendanceDraft, userId: string): { marks: AttendanceDraft; overtaken: string[] } {
  const open = unsavedMarks(records, draft)
  const marked = records.filter(record => open[record.id])
  const changedByOthers = (record: AttendanceRecord) => open[record.id].revision !== record.revision && record.updated_by !== userId
  return {
    marks: Object.fromEntries(marked.filter(record => !changedByOthers(record)).map(record => [record.id, { ...open[record.id], revision: record.revision }])),
    overtaken: marked.filter(changedByOthers).map(record => record.id),
  }
}

export function prepareAttendanceChanges(records: AttendanceRecord[], draft: AttendanceDraft): { changes: AttendanceChange[]; error: string } {
  const changes: AttendanceChange[] = []
  for (const record of records) {
    const entry = draft[record.id]
    if (!entry || entry.status === (record.status ?? '')) continue
    if (!Object.hasOwn(attendanceLabels, entry.status)) return { changes: [], error: 'Pilih status kehadiran yang valid.' }
    const reason = entry.reason.trim()
    if (reason.length > 300 || (record.status !== null && reason.length < 5)) return { changes: [], error: `Isi alasan koreksi 5–300 karakter untuk ${record.student_name}.` }
    changes.push({ id: record.id, status: entry.status as AttendanceStatus, revision: record.revision, reason })
  }
  return { changes, error: changes.length ? '' : 'Belum ada perubahan status untuk disimpan.' }
}
