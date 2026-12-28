import type { SupabaseClient } from '@supabase/supabase-js'
import { normalisasiError } from '../../lib/api/index.ts'
import { statusCode, type ReferenceInput, type ReferenceItem, type RetentionCategory, type RetentionInput, type RetentionPolicy } from './settings-model.ts'

// Penyimpanan selalu meminta baris kembali dengan `.single()`: perubahan yang disaring
// RLS menghasilkan nol baris, dan itu harus menjadi galat, bukan "tersimpan".

const duplicate = { pesan: { '23505': 'Nama itu sudah dipakai. Pilih nama lain atau ubah yang sudah ada.' } }

export async function simpanKkm(client: SupabaseClient, kkm: number): Promise<void> {
  const { error } = await client.from('grading_settings').update({ kkm }).eq('id', true).select('id').single()
  if (error) throw normalisasiError(error)
}

export async function daftarStatusAbsensi(client: SupabaseClient, signal: AbortSignal): Promise<ReferenceItem[]> {
  const { data, error } = await client.from('teacher_attendance_status_types').select('code,label,is_active').order('created_at').order('code').abortSignal(signal)
  if (error) throw normalisasiError(error)
  return ((data ?? []) as { code: string; label: string; is_active: boolean }[])
    .map(row => ({ id: row.code, name: row.label, category: '', isActive: row.is_active }))
}

export async function simpanStatusAbsensi(client: SupabaseClient, code: string | null, input: ReferenceInput): Promise<void> {
  const table = client.from('teacher_attendance_status_types')
  const row = { label: input.name.trim(), is_active: input.isActive }
  const { error } = await (code === null
    ? table.insert({ code: statusCode(input.name), ...row }).select('code').single()
    : table.update(row).eq('code', code).select('code').single())
  if (error) throw normalisasiError(error, duplicate)
}

export async function daftarJenisDokumen(client: SupabaseClient, signal: AbortSignal): Promise<ReferenceItem[]> {
  const { data, error } = await client.from('teacher_document_types').select('id,name,category,is_active').order('category').order('name').abortSignal(signal)
  if (error) throw normalisasiError(error)
  return ((data ?? []) as { id: string; name: string; category: string; is_active: boolean }[])
    .map(row => ({ id: row.id, name: row.name, category: row.category, isActive: row.is_active }))
}

export async function simpanJenisDokumen(client: SupabaseClient, id: string | null, input: ReferenceInput): Promise<void> {
  const table = client.from('teacher_document_types')
  const row = { name: input.name.trim(), category: input.category, is_active: input.isActive }
  const { error } = await (id === null ? table.insert(row).select('id').single() : table.update(row).eq('id', id).select('id').single())
  if (error) throw normalisasiError(error, duplicate)
}

export async function daftarMasaSimpan(client: SupabaseClient, signal: AbortSignal): Promise<RetentionPolicy[]> {
  const { data, error } = await client.from('retention_policies').select('category,retention_years,retention_unit,action').order('category').abortSignal(signal)
  if (error) throw normalisasiError(error)
  return (data ?? []) as RetentionPolicy[]
}

export async function simpanMasaSimpan(client: SupabaseClient, category: RetentionCategory, input: RetentionInput): Promise<void> {
  const { error } = await client.from('retention_policies')
    .update({ retention_years: input.years, retention_unit: input.unit, action: input.action })
    .eq('category', category).select('category').single()
  if (error) throw normalisasiError(error)
}
