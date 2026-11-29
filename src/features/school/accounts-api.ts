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

export async function daftarAkunMenunggu(client: SupabaseClient): Promise<PendingAccount[]> {
  const { data, error } = await client.rpc('list_pending_school_accounts')
  if (error) throw error
  return (data ?? []) as PendingAccount[]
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
