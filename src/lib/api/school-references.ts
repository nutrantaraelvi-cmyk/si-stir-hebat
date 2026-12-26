import type { SupabaseClient } from '@supabase/supabase-js'
import { hasMoreReferences, referenceLimit } from '../../utils/references.ts'
import { cacheKueri } from './cache.ts'

const AWALAN = 'rujukan:'
const TTL_MS = 5 * 60_000

type NamaTerkait = { name: string }
export type PenugasanMengajar = { id: string; school_classes: NamaTerkait; subjects: NamaTerkait }
export type PenugasanJadwal = PenugasanMengajar & { teachers: NamaTerkait }
export type KelasJadwal = { id: string; name: string; academic_years: NamaTerkait }
export type KontakSekolah = { name: string; whatsapp_number?: string }
export type DaftarRujukan<T> = { items: T[]; truncated: boolean }
type OpsiRujukan<T> = {
  /** Hasil kosong tidak disimpan: penugasan yang baru dibuat admin harus langsung terlihat. */
  adaIsi: (nilai: T) => boolean
  signal?: AbortSignal
}

/**
 * Rujukan sekolah (kelas, tahun ajaran, mata pelajaran, penugasan) jarang berubah, jadi satu
 * muatan dipakai bersama semua halaman selama beberapa menit. Kunci memuat id akun karena RLS
 * memberi hasil berbeda per akun. Jangan dipakai untuk data murid.
 */
export function ambilRujukan<T>(nama: string, userId: string, loader: () => Promise<T>, { adaIsi, signal }: OpsiRujukan<T>): Promise<T> {
  return cacheKueri.ambil(`${AWALAN}${nama}:${userId}`, loader, { ttlMs: TTL_MS, signal, layakSimpan: adaIsi })
}

/** Panggil setelah data sekolah diubah, setelah penyimpanan ditolak, dan saat pengguna memuat ulang. */
export function lupakanRujukan() { cacheKueri.hapusAwalan(AWALAN) }

function daftar<T>(result: { data: T[] | null; error: unknown; count: number | null }): DaftarRujukan<T> {
  if (result.error) throw result.error
  return { items: (result.data ?? []).slice(0, referenceLimit), truncated: hasMoreReferences(result) }
}
const adaBaris = (hasil: DaftarRujukan<unknown>) => hasil.items.length > 0

/** Penugasan aktif guru yang masuk (dibatasi RLS), untuk materi, tugas, modul ajar, dan asesmen. */
export function penugasanMengajar(client: SupabaseClient, userId: string, signal?: AbortSignal): Promise<DaftarRujukan<PenugasanMengajar>> {
  return ambilRujukan('penugasan', userId, async () => daftar(await client.from('teacher_assignments')
    .select('id,school_classes!inner(name),subjects!inner(name)', { count: 'exact' })
    .eq('is_active', true).eq('school_classes.is_active', true).eq('subjects.is_active', true)
    .limit(referenceLimit).overrideTypes<PenugasanMengajar[], { merge: false }>()), { adaIsi: adaBaris, signal })
}

/** Semua penugasan aktif beserta nama gurunya, untuk admin yang menyusun jadwal. */
export function penugasanJadwal(client: SupabaseClient, userId: string, signal?: AbortSignal): Promise<DaftarRujukan<PenugasanJadwal>> {
  return ambilRujukan('penugasan-jadwal', userId, async () => daftar(await client.from('teacher_assignments')
    .select('id,teachers!inner(name),school_classes!inner(name),subjects!inner(name)', { count: 'exact' })
    .eq('is_active', true).eq('teachers.is_active', true).eq('school_classes.is_active', true).eq('subjects.is_active', true)
    .limit(referenceLimit).overrideTypes<PenugasanJadwal[], { merge: false }>()), { adaIsi: adaBaris, signal })
}

export function kelasJadwal(client: SupabaseClient, userId: string, signal?: AbortSignal): Promise<DaftarRujukan<KelasJadwal>> {
  return ambilRujukan('kelas-jadwal', userId, async () => daftar(await client.from('school_classes')
    .select('id,name,academic_years!inner(name)', { count: 'exact' }).order('name').order('id')
    .limit(referenceLimit).overrideTypes<KelasJadwal[], { merge: false }>()), { adaIsi: adaBaris, signal })
}

export function kontakSekolah(client: SupabaseClient, userId: string, signal?: AbortSignal): Promise<KontakSekolah | null> {
  return ambilRujukan<KontakSekolah | null>('kontak', userId, async () => {
    const { data, error } = await client.from('school_settings').select('name,whatsapp_number').maybeSingle()
    if (error) throw error
    return data as KontakSekolah | null
  }, { adaIsi: kontak => kontak !== null, signal })
}
