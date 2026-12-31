import type { SupabaseClient } from '@supabase/supabase-js'
import { hasMoreReferences, referenceLimit } from '../../../utils/references.ts'
import type { AttendanceChange, AttendanceRecord, SavedMark } from '../attendance-model.ts'
import type { AttendanceHistoryItem } from '../AttendanceHistory.tsx'
import type { ReportRecord } from '../report-model.ts'

export type AttendanceSession = { id: string; class_id: string; held_on: string }
export type ClassChoice = { id: string; name: string; academic_year_id: string; is_active: boolean }
export type AttendanceImportItem = { id: string; source_name: string; row_count: number; changed_count: number; created_at: string }

export const SESSION_PAGE_SIZE = 20
const MAX_ROSTER = 100
const MAX_HISTORY = 200
const MAX_REPORT_SESSIONS = 31
const MAX_YEARS = 200
const datePattern = /^\d{4}-\d{2}-\d{2}$/

function requireId(value: string, label: string) {
  if (!value.trim()) throw new Error(`${label} tidak valid.`)
}

export async function daftarSesiAbsensi(client: SupabaseClient, page = 0): Promise<{ items: AttendanceSession[]; hasMore: boolean }> {
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new Error('Halaman sesi absensi tidak valid.')
  const from = page * SESSION_PAGE_SIZE
  const { data, error } = await client.from('attendance_sessions').select('id,class_id,held_on')
    .order('held_on', { ascending: false }).order('created_at', { ascending: false }).order('id')
    .range(from, from + SESSION_PAGE_SIZE)
  if (error) throw error
  const rows = (data ?? []) as AttendanceSession[]
  return { items: rows.slice(0, SESSION_PAGE_SIZE), hasMore: rows.length > SESSION_PAGE_SIZE }
}

export async function muatReferensiKelas(client: SupabaseClient): Promise<{ classes: ClassChoice[]; years: Record<string, string>; truncated: boolean }> {
  const [classResult, yearResult] = await Promise.all([
    client.from('school_classes').select('id,name,academic_year_id,is_active', { count: 'exact' }).order('name').limit(referenceLimit),
    client.from('academic_years').select('id,name').limit(MAX_YEARS + 1),
  ])
  if (classResult.error) throw classResult.error
  if (yearResult.error) throw yearResult.error
  const years = (yearResult.data ?? []) as { id: string; name: string }[]
  return {
    classes: (classResult.data ?? []) as ClassChoice[],
    years: Object.fromEntries(years.slice(0, MAX_YEARS).map(year => [year.id, year.name])),
    truncated: hasMoreReferences(classResult) || years.length > MAX_YEARS,
  }
}

/** Kelas yang boleh diisi guru ini; hanya untuk tampilan, RLS tetap menjadi keputusan akhir. */
export async function kelasPenugasanGuru(client: SupabaseClient, userId: string): Promise<{ classIds: string[]; truncated: boolean }> {
  requireId(userId, 'Pengguna')
  const [teacher, assignments, subjects] = await Promise.all([
    client.from('teachers').select('id').eq('profile_id', userId).eq('is_active', true).maybeSingle(),
    client.from('teacher_assignments').select('teacher_id,class_id,subject_id', { count: 'exact' }).eq('is_active', true).limit(referenceLimit),
    client.from('subjects').select('id', { count: 'exact' }).eq('is_active', true).limit(referenceLimit),
  ])
  for (const result of [teacher, assignments, subjects]) if (result.error) throw result.error
  const teacherId = (teacher.data as { id: string } | null)?.id
  const activeSubjects = new Set(((subjects.data ?? []) as { id: string }[]).map(subject => subject.id))
  const rows = (assignments.data ?? []) as { teacher_id: string; class_id: string; subject_id: string }[]
  const classIds = [...new Set(rows.filter(row => row.teacher_id === teacherId && activeSubjects.has(row.subject_id)).map(row => row.class_id))]
  return { classIds, truncated: hasMoreReferences(assignments) || hasMoreReferences(subjects) }
}

export async function daftarCatatanSesi(client: SupabaseClient, sessionId: string): Promise<AttendanceRecord[]> {
  requireId(sessionId, 'Sesi absensi')
  const { data, error } = await client.from('attendance_records').select('id,session_id,student_code,student_name,status,revision,updated_by')
    .eq('session_id', sessionId).order('student_name').limit(MAX_ROSTER + 1)
  if (error) throw error
  const rows = (data ?? []) as AttendanceRecord[]
  if (rows.length > MAX_ROSTER) throw new Error(`Roster melebihi ${MAX_ROSTER} peserta.`)
  return rows
}

/** Khusus staf: kolomnya tertutup dari Data API agar murid tidak ikut membacanya. Kosong bila bukan susulan. */
export async function alasanSusulan(client: SupabaseClient, sessionId: string): Promise<string> {
  requireId(sessionId, 'Sesi absensi')
  const { data, error } = await client.rpc('attendance_late_reason', { target_session: sessionId })
  if (error) throw error
  return typeof data === 'string' ? data : ''
}

export async function riwayatPerubahanAbsensi(client: SupabaseClient, recordIds: readonly string[]): Promise<{ items: AttendanceHistoryItem[]; truncated: boolean }> {
  if (!recordIds.length) return { items: [], truncated: false }
  const { data, error } = await client.from('attendance_changes').select('id,record_id,old_status,new_status,reason,created_at')
    .in('record_id', [...recordIds]).order('created_at', { ascending: false }).limit(MAX_HISTORY + 1)
  if (error) throw error
  const rows = (data ?? []) as AttendanceHistoryItem[]
  return { items: rows.slice(0, MAX_HISTORY), truncated: rows.length > MAX_HISTORY }
}

// 404 kosong dari gateway diteruskan supabase-js sebagai sukses tanpa data. Tanpa cek ini
// absensi yang tidak pernah tercatat dilaporkan tersimpan dan dihapus dari antrean luring.
function savedCount(data: unknown): number {
  if (typeof data !== 'number') throw new Error('Jawaban server tidak dikenali.')
  return data
}

/** Satu transaksi di server; gagal dengan kode 40001 bila revisi sudah diubah orang lain. */
export async function simpanAbsensi(client: SupabaseClient, sessionId: string, changes: readonly AttendanceChange[]): Promise<number> {
  requireId(sessionId, 'Sesi absensi')
  if (!changes.length) throw new Error('Belum ada perubahan absensi untuk disimpan.')
  const { data, error } = await client.rpc('record_attendance', { target_session: sessionId, changes })
  if (error) throw error
  return savedCount(data)
}

export async function buatSesiAbsensi(client: SupabaseClient, classId: string, heldOn: string, lateReason = ''): Promise<string> {
  requireId(classId, 'Kelas')
  if (!datePattern.test(heldOn)) throw new Error('Tanggal sesi tidak valid.')
  const { data, error } = await client.from('attendance_sessions').insert({ class_id: classId, held_on: heldOn, ...(lateReason ? { late_reason: lateReason } : {}) }).select('id').single()
  if (error) throw error
  return (data as { id: string }).id
}

export async function catatanSaatIni(client: SupabaseClient, recordIds: readonly string[]): Promise<Record<string, SavedMark>> {
  if (!recordIds.length) return {}
  const { data, error } = await client.from('attendance_records').select('id,status,revision').in('id', [...recordIds])
  if (error) throw error
  return Object.fromEntries(((data ?? []) as (SavedMark & { id: string })[]).map(({ id, status, revision }) => [id, { status, revision }]))
}

export async function riwayatImporAbsensi(client: SupabaseClient, sessionId: string): Promise<AttendanceImportItem[]> {
  requireId(sessionId, 'Sesi absensi')
  const { data, error } = await client.from('attendance_imports').select('id,source_name,row_count,changed_count,created_at')
    .eq('session_id', sessionId).order('created_at', { ascending: false }).limit(20)
  if (error) throw error
  return (data ?? []) as AttendanceImportItem[]
}

export type ImportInput = {
  sessionId: string
  changes: readonly AttendanceChange[]
  requestId: string
  sourceName: string
  sourceSha256: string
  sourceRows: number
}

/** `requestId` yang sama membuat kirim ulang tidak menggandakan impor. */
export async function imporAbsensi(client: SupabaseClient, input: ImportInput): Promise<number> {
  if (!input.sessionId.trim() || !input.requestId.trim() || !input.sourceSha256.trim() || !input.changes.length
    || !Number.isSafeInteger(input.sourceRows) || input.sourceRows < 0) {
    throw new Error('Data impor absensi tidak valid.')
  }
  const { data, error } = await client.rpc('import_attendance', {
    target_session: input.sessionId,
    changes: input.changes,
    request_id: input.requestId,
    source_name: input.sourceName,
    source_sha256: input.sourceSha256,
    source_rows: input.sourceRows,
  })
  if (error) throw error
  return savedCount(data)
}

export async function sesiRekapAbsensi(client: SupabaseClient, classId: string, start: string, end: string, signal?: AbortSignal): Promise<{ id: string; held_on: string }[]> {
  requireId(classId, 'Kelas')
  if (!datePattern.test(start) || !datePattern.test(end) || start > end) throw new Error('Rentang rekap tidak valid.')
  let query = client.from('attendance_sessions').select('id,held_on').eq('class_id', classId).gte('held_on', start).lte('held_on', end)
    .order('held_on').order('id').limit(MAX_REPORT_SESSIONS + 1)
  if (signal) query = query.abortSignal(signal)
  const { data, error } = await query
  if (error) throw error
  const rows = (data ?? []) as { id: string; held_on: string }[]
  if (rows.length > MAX_REPORT_SESSIONS) throw new Error(`Rekap melebihi ${MAX_REPORT_SESSIONS} sesi.`)
  return rows
}

/** Satu permintaan per sesi agar tidak terkena batas 1.000 baris bawaan Data API. */
export async function catatanRekapSesi(client: SupabaseClient, sessionId: string, signal?: AbortSignal): Promise<ReportRecord[]> {
  requireId(sessionId, 'Sesi absensi')
  let query = client.from('attendance_records').select('student_id,student_code,student_name,status').eq('session_id', sessionId).order('id').limit(MAX_ROSTER + 1)
  if (signal) query = query.abortSignal(signal)
  const { data, error } = await query
  if (error) throw error
  const rows = (data ?? []) as ReportRecord[]
  if (rows.length > MAX_ROSTER) throw new Error(`Roster melebihi ${MAX_ROSTER} peserta.`)
  return rows
}
