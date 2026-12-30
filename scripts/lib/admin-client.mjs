// Dipakai skrip operator (buat-akun, impor-murid). Kunci hanya dibaca dari environment.
import { createClient } from '@supabase/supabase-js'

export function connectAdmin(guide) {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error(`VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus diisi (lihat ${guide})`)
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function listAllUsers(client) {
  const collect = async (page, acc) => {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`tidak bisa membaca daftar akun: ${error.message}`)
    const next = [...acc, ...data.users]
    return data.users.length < 1000 ? next : collect(page + 1, next)
  }
  return collect(1, [])
}

/** Administrator yang dicatat sebagai pelaku. */
export async function findActor(client, users, adminEmail) {
  const { data, error } = await client.from('profiles').select('id').eq('role', 'administrator')
  if (error) throw new Error(`tidak bisa membaca administrator: ${error.message}`)
  const adminIds = new Set(data.map((row) => row.id))
  const candidates = users.filter((user) => adminIds.has(user.id))
  const chosen = adminEmail ? candidates.filter((user) => user.email?.toLowerCase() === adminEmail) : candidates
  if (chosen.length !== 1) {
    throw new Error(adminEmail
      ? `${adminEmail} bukan administrator`
      : 'ada lebih dari satu administrator (atau tidak ada); tambahkan --admin=email-admin@contoh.id')
  }
  return chosen[0]
}
