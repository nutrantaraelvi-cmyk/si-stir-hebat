import type { SupabaseClient } from '@supabase/supabase-js'

/** Nilai bawaan tabel `grading_settings`; dipakai hanya bila barisnya belum ada. */
export const KKM_DEFAULT = 75 as const

export type KetuntasanStatus = 'tuntas' | 'belum_tuntas' | 'belum_dinilai'

/** KKM sekolah dari database. Gagal membaca berarti galat, bukan diam-diam memakai bawaan. */
export async function ambilKkm(client: SupabaseClient, signal: AbortSignal): Promise<number> {
  const { data, error } = await client.from('grading_settings').select('kkm').eq('id', true).abortSignal(signal).maybeSingle()
  if (error) throw error
  if (data?.kkm == null) return KKM_DEFAULT
  const kkm = Number(data.kkm)
  if (!Number.isFinite(kkm)) throw new Error('KKM tidak valid')
  return kkm
}

// Nilai, maksimum, dan KKM disimpan paling banyak dua desimal. Membandingkan bilangan
// bulat menghindari pembulatan pecahan: 57/100*100 menghasilkan 56,99999999999999.
const hundredths = (value: number) => Math.round(value * 100)

export function statusKetuntasan(skor: number | null | undefined, maksimum: number | null | undefined, kkm: number): KetuntasanStatus {
  if (skor === null || skor === undefined || Number.isNaN(skor)) return 'belum_dinilai'
  if (maksimum === null || maksimum === undefined || !Number.isFinite(maksimum) || maksimum <= 0) return 'belum_dinilai'
  return hundredths(skor) * 10000 >= hundredths(kkm) * hundredths(maksimum) ? 'tuntas' : 'belum_tuntas'
}

export function labelKetuntasan(skor: number | null | undefined, maksimum: number | null | undefined, kkm: number) {
  const status = statusKetuntasan(skor, maksimum, kkm)
  return status === 'tuntas' ? 'Tuntas' : status === 'belum_tuntas' ? 'Belum tuntas' : 'Belum dinilai'
}
