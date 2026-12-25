import type { SupabaseClient } from '@supabase/supabase-js'

export type ClientErrorEntry = {
  id: number
  message: string
  path: string | null
  source: 'boundary' | 'window' | 'promise'
  created_at: string
}

export const CLIENT_ERROR_LIMIT = 50

export const clientErrorSourceLabels: Record<ClientErrorEntry['source'], string> = {
  boundary: 'Tampilan halaman',
  window: 'Skrip',
  promise: 'Permintaan data',
}

// RLS hanya mengizinkan administrator membaca laporan 30 hari terakhir; peran lain
// menerima daftar kosong. Akun pelapor sengaja tidak diambil karena tidak ditampilkan.
export async function daftarGalatAplikasi(client: SupabaseClient): Promise<{ items: ClientErrorEntry[]; hasMore: boolean }> {
  const { data, error } = await client.from('client_errors')
    .select('id,message,path,source,created_at')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(CLIENT_ERROR_LIMIT + 1)
  if (error) throw error
  const rows = (data ?? []) as ClientErrorEntry[]
  return { items: rows.slice(0, CLIENT_ERROR_LIMIT), hasMore: rows.length > CLIENT_ERROR_LIMIT }
}
