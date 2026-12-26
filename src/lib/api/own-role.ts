import type { SupabaseClient } from '@supabase/supabase-js'
import type { SchoolRole } from '../../utils/permissions.ts'
import { cacheKueri } from './cache.ts'
import { normalisasiError } from './errors.ts'

const TTL_MS = 5 * 60_000

/**
 * Peran akun sendiri, hanya untuk menentukan tampilan; otorisasi tetap di RLS.
 * Header dan setiap halaman memakai satu bacaan yang sama, jadi pindah halaman tidak menunggu
 * kueri peran lagi. `pending` tidak disimpan supaya akun yang baru disetujui langsung terbuka.
 * Galatnya `ApiError`: `retryable` berarti gangguan sementara, bukan penolakan akses.
 */
export function fetchOwnRole(client: SupabaseClient, userId: string, opsi: { signal?: AbortSignal; segarkan?: boolean } = {}): Promise<SchoolRole> {
  return cacheKueri.ambil(`peran:${userId}`, async () => {
    const { data, error, status } = await client.from('profiles').select('role').eq('id', userId).maybeSingle()
    if (error) throw normalisasiError({ ...error, status })
    return ((data as { role?: string } | null)?.role ?? 'pending') as SchoolRole
  }, { ...opsi, ttlMs: TTL_MS, layakSimpan: role => role !== 'pending' })
}
