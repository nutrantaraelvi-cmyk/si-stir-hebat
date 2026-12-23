import type { SupabaseClient } from '@supabase/supabase-js'

export type AssignableRole = 'principal' | 'teacher' | 'student' | 'parent'
export type PendingAccount = {
  profile_id: string
  full_name: string
  email: string
  created_at: string
  requested_role: AssignableRole | null
  verified_role: AssignableRole | null
  verified_at: string | null
}

export const roleLabels: Record<AssignableRole, string> = {
  student: 'Murid',
  parent: 'Orang Tua/Wali',
  teacher: 'Guru',
  principal: 'Kepala Sekolah',
}

// Sama dengan `limit 200` di RPC list_pending_school_accounts (migrasi 20261126100000).
export const PENDING_ACCOUNTS_LIMIT = 200

export type PendingAccountsPage = { accounts: PendingAccount[]; hasMore: boolean }

export async function daftarAkunMenunggu(client: SupabaseClient): Promise<PendingAccountsPage> {
  const { data, error } = await client.rpc('list_pending_school_accounts')
  if (error) throw error
  const accounts = (data ?? []) as PendingAccount[]
  // RPC mengembalikan akun terlama lebih dulu dan berhenti di batas; hasil penuh berarti mungkin ada akun lain.
  return { accounts, hasMore: accounts.length >= PENDING_ACCOUNTS_LIMIT }
}

export async function verifikasiIdentitas(client: SupabaseClient, profileId: string, role: AssignableRole) {
  const { error } = await client.rpc('verify_school_account_identity', { target_profile_id: profileId, verified_role: role })
  if (error) throw error
}

export async function batalkanVerifikasi(client: SupabaseClient, profileId: string) {
  const { error } = await client.rpc('reset_school_account_verification', { target_profile_id: profileId })
  if (error) throw error
}

export async function aktifkanAkun(client: SupabaseClient, profileId: string, role: AssignableRole) {
  const { error } = await client.rpc('assign_school_role', { target_profile_id: profileId, next_role: role })
  if (error) throw error
}

export type LinkKind = 'teacher' | 'student' | 'parent'
/** Diisi halaman Akun sekolah setelah aktivasi agar admin langsung menautkan akun. */
export type LinkPrefill = { email: string; kind: LinkKind }
export type SchoolAccount = { profile_id: string; full_name: string; email: string; role: string }

// RLS profiles hanya membuka baris sendiri; admin mencari akun lain lewat RPC ini.
export async function cariAkunSekolah(client: SupabaseClient, email: string): Promise<SchoolAccount | null> {
  const { data, error } = await client.rpc('find_school_account', { lookup_email: email })
  if (error) throw error
  return ((data ?? []) as SchoolAccount[])[0] ?? null
}
