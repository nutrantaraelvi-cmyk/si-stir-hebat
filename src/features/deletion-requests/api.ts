import type { SupabaseClient } from '@supabase/supabase-js'

// Permintaan penghapusan data (tabel deletion_requests). Admin mencatat permintaan,
// kepala sekolah memutuskan, admin mencatat pelaksanaan. Validasi di sini hanya untuk
// umpan balik cepat; CHECK, RLS, dan RPC di database tetap penentu.

export type DeletionSubjectType = 'student' | 'teacher' | 'parent' | 'other'
export type DeletionStatus = 'pending' | 'approved' | 'rejected' | 'executed'

export type DeletionRequest = {
  id: string
  requester_name: string
  subject_type: DeletionSubjectType
  subject_description: string
  reason: string
  status: DeletionStatus
  decision_note: string
  execution_note: string
  decided_at: string | null
  executed_at: string | null
  created_at: string
}

export type DeletionRequestInput = {
  requesterName: string
  subjectType: string
  subjectDescription: string
  reason: string
}

export const deletionSubjectLabels: Record<DeletionSubjectType, string> = {
  student: 'Murid', teacher: 'Guru', parent: 'Orang tua/wali', other: 'Lainnya',
}

export const deletionStatusLabels: Record<DeletionStatus, string> = {
  pending: 'Menunggu keputusan', approved: 'Disetujui, belum dilaksanakan', rejected: 'Ditolak', executed: 'Sudah dilaksanakan',
}

export const deletionStatusTones: Record<DeletionStatus, 'warning' | 'success' | 'danger' | 'neutral'> = {
  pending: 'warning', approved: 'success', rejected: 'danger', executed: 'neutral',
}

const subjectTypes = Object.keys(deletionSubjectLabels) as DeletionSubjectType[]
export const isDeletionSubjectType = (value: string): value is DeletionSubjectType => (subjectTypes as string[]).includes(value)

const length = (value: string) => Array.from(value.trim()).length

export function validateDeletionRequest(input: DeletionRequestInput): string {
  if (length(input.requesterName) < 1) return 'Tulis nama pemohon.'
  if (length(input.requesterName) > 160) return 'Nama pemohon paling panjang 160 karakter.'
  if (!isDeletionSubjectType(input.subjectType)) return 'Pilih jenis data.'
  if (length(input.subjectDescription) < 1) return 'Jelaskan data yang diminta dihapus.'
  if (length(input.subjectDescription) > 1000) return 'Penjelasan data paling panjang 1000 karakter.'
  if (length(input.reason) < 1) return 'Tulis alasan permintaan.'
  if (length(input.reason) > 2000) return 'Alasan paling panjang 2000 karakter.'
  return ''
}

function validateNote(note: string): string {
  if (length(note) < 3) return 'Tulis catatan, minimal 3 karakter.'
  if (length(note) > 2000) return 'Catatan paling panjang 2000 karakter.'
  return ''
}

export const validateDecisionNote = validateNote
export const validateExecutionNote = validateNote

/** Pesan Indonesia untuk kode galat PostgreSQL; pesan server tidak ditampilkan. */
export function deletionRequestErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : ''
  if (code === '40001') return 'Permintaan ini sudah berubah. Muat ulang daftar lalu coba lagi.'
  if (code === '42501') return 'Akun ini tidak dapat melakukan tindakan tersebut.'
  if (code === '22023' || code === '23514') return 'Isian belum sesuai. Periksa lagi lalu coba kirim.'
  if (error instanceof Error && error.message && !code) return error.message
  return 'Permintaan belum berhasil. Silakan coba lagi.'
}

const columns = 'id,requester_name,subject_type,subject_description,reason,status,decision_note,execution_note,decided_at,executed_at,created_at'
export const DELETION_PAGE_SIZE = 25

export type DeletionFilter = 'open' | 'all'

/** Antrean: admin melihat yang menunggu dan yang siap dilaksanakan; kepala sekolah yang menunggu. */
export async function daftarPermintaanPenghapusan(client: SupabaseClient, { filter = 'open', openStatuses = ['pending'] as DeletionStatus[] } = {}, signal?: AbortSignal): Promise<{ items: DeletionRequest[]; hasMore: boolean }> {
  let query = client.from('deletion_requests').select(columns)
    .order('created_at', { ascending: filter === 'open' }).order('id', { ascending: true })
    .range(0, DELETION_PAGE_SIZE)
  if (filter === 'open') query = query.in('status', openStatuses)
  if (signal) query = query.abortSignal(signal)
  const { data, error } = await query
  if (error) throw error
  const rows = (data ?? []) as DeletionRequest[]
  return { items: rows.slice(0, DELETION_PAGE_SIZE), hasMore: rows.length > DELETION_PAGE_SIZE }
}

export async function buatPermintaanPenghapusan(client: SupabaseClient, input: DeletionRequestInput): Promise<void> {
  const invalid = validateDeletionRequest(input)
  if (invalid) throw new Error(invalid)
  const { error } = await client.from('deletion_requests').insert({
    requester_name: input.requesterName.trim(), subject_type: input.subjectType,
    subject_description: input.subjectDescription.trim(), reason: input.reason.trim(),
  })
  if (error) throw error
}

export async function putuskanPermintaanPenghapusan(client: SupabaseClient, id: string, approved: boolean, note: string): Promise<void> {
  const invalid = validateDecisionNote(note)
  if (invalid) throw new Error(invalid)
  const { error } = await client.rpc('decide_deletion_request', { target_id: id, approved, note: note.trim() })
  if (error) throw error
}

export async function catatPelaksanaanPenghapusan(client: SupabaseClient, id: string, note: string): Promise<void> {
  const invalid = validateExecutionNote(note)
  if (invalid) throw new Error(invalid)
  const { error } = await client.rpc('execute_deletion_request', { target_id: id, note: note.trim() })
  if (error) throw error
}
