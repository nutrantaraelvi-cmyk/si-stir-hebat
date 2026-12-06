import type { SupabaseClient } from '@supabase/supabase-js'

// Pengajuan perubahan data murid. Validasi di sini hanya untuk umpan balik cepat;
// RPC submit/cancel/review_student_data_change tetap menjadi penentu.

export type DataChangeField = 'name' | 'class' | 'other'
export type DataChangeStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled'

export type DataChangeRequest = {
  id: string
  student_id: string
  field: DataChangeField
  current_value: string
  requested_value: string
  reason: string
  status: DataChangeStatus
  review_note: string
  reviewed_at: string | null
  revision: number
  created_at: string
  student?: { name: string; code: string } | null
}

export const dataChangeFieldLabels: Record<DataChangeField, string> = {
  name: 'Nama', class: 'Kelas', other: 'Data lainnya',
}

export const dataChangeStatusLabels: Record<DataChangeStatus, string> = {
  submitted: 'Menunggu', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan',
}

export const dataChangeStatusTones: Record<DataChangeStatus, 'warning' | 'success' | 'danger' | 'neutral'> = {
  submitted: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral',
}

const fields = Object.keys(dataChangeFieldLabels) as DataChangeField[]
export const isDataChangeField = (value: string): value is DataChangeField => (fields as string[]).includes(value)

const length = (value: string) => Array.from(value.trim()).length

export function validateDataChange(field: string, requested: string, reason: string, currentName = ''): string {
  if (!isDataChangeField(field)) return 'Pilih jenis data yang ingin diubah.'
  const value = requested.trim()
  if (!value) return 'Tulis data yang benar.'
  if (field === 'name' && length(value) > 120) return 'Nama paling panjang 120 huruf.'
  if (length(value) > 300) return 'Data yang benar paling panjang 300 huruf.'
  if (field === 'name' && value === currentName.trim()) return 'Nama yang kamu tulis sama dengan nama sekarang.'
  if (length(reason) < 5) return 'Tulis alasannya, paling sedikit 5 huruf.'
  if (length(reason) > 500) return 'Alasan paling panjang 500 huruf.'
  return ''
}

export function validateReview(decision: 'approved' | 'rejected', note: string): string {
  if (length(note) > 500) return 'Catatan paling panjang 500 karakter.'
  if (decision === 'rejected' && length(note) < 5) return 'Tulis alasan penolakan, minimal 5 karakter.'
  return ''
}

/** Pesan Indonesia untuk kode galat PostgreSQL dari RPC pengajuan. */
export function dataChangeErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : ''
  if (code === '23505') return 'Masih ada pengajuan yang menunggu untuk data ini. Tunggu hasilnya atau batalkan dulu.'
  if (code === '40001') return 'Pengajuan ini sudah berubah. Muat ulang daftar lalu coba lagi.'
  if (code === '42501') return 'Akun ini tidak dapat melakukan tindakan tersebut.'
  if (code === '22023') return 'Isian belum sesuai. Periksa lagi lalu coba kirim.'
  if (code === '55000') return 'Data murid tidak aktif sehingga perubahan nama tidak dapat diterapkan.'
  if (error instanceof Error && error.message && !code) return error.message
  return 'Permintaan belum berhasil. Silakan coba lagi.'
}

const columns = 'id,student_id,field,current_value,requested_value,reason,status,review_note,reviewed_at,revision,created_at'
export const DATA_CHANGE_PAGE_SIZE = 25

type Row = Omit<DataChangeRequest, 'student'> & { students?: unknown }

function normalize(row: Row): DataChangeRequest {
  const relation = Array.isArray(row.students) ? row.students[0] : row.students
  const student = relation && typeof relation === 'object' && typeof (relation as { name?: unknown }).name === 'string'
    ? { name: (relation as { name: string }).name, code: String((relation as { code?: unknown }).code ?? '') }
    : null
  const { students: _ignored, ...rest } = row
  void _ignored
  return { ...rest, student }
}

export async function daftarPengajuanData(client: SupabaseClient, { withStudent = false, openOnly = false, page = 0 } = {}, signal?: AbortSignal): Promise<{ items: DataChangeRequest[]; hasMore: boolean }> {
  if (!Number.isSafeInteger(page) || page < 0 || page > 10000) throw new Error('Halaman tidak valid.')
  let query = client.from('student_data_change_requests').select(withStudent ? `${columns},students(name,code)` : columns)
    .order('created_at', { ascending: openOnly }).order('id', { ascending: true })
    .range(page * DATA_CHANGE_PAGE_SIZE, page * DATA_CHANGE_PAGE_SIZE + DATA_CHANGE_PAGE_SIZE)
  if (openOnly) query = query.eq('status', 'submitted')
  if (signal) query = query.abortSignal(signal)
  const { data, error } = await query
  if (error) throw error
  const rows = ((data ?? []) as unknown as Row[]).map(normalize)
  return { items: rows.slice(0, DATA_CHANGE_PAGE_SIZE), hasMore: rows.length > DATA_CHANGE_PAGE_SIZE }
}

export async function ajukanPerubahanData(client: SupabaseClient, field: DataChangeField, requested: string, reason: string): Promise<DataChangeRequest> {
  const { data, error } = await client.rpc('submit_student_data_change', { target_field: field, requested: requested.trim(), reason: reason.trim() })
  if (error) throw error
  return normalize(data as Row)
}

export async function batalkanPerubahanData(client: SupabaseClient, request: Pick<DataChangeRequest, 'id' | 'revision'>): Promise<DataChangeRequest> {
  const { data, error } = await client.rpc('cancel_student_data_change', { target_id: request.id, expected_revision: request.revision })
  if (error) throw error
  return normalize(data as Row)
}

export async function tinjauPerubahanData(client: SupabaseClient, request: Pick<DataChangeRequest, 'id' | 'revision'>, decision: 'approved' | 'rejected', note: string): Promise<DataChangeRequest> {
  const invalid = validateReview(decision, note)
  if (invalid) throw new Error(invalid)
  const { data, error } = await client.rpc('review_student_data_change', { target_id: request.id, expected_revision: request.revision, decision, note: note.trim() })
  if (error) throw error
  return normalize(data as Row)
}
