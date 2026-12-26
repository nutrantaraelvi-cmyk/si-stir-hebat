/**
 * Cache kueri di memori (pola cache-aside) untuk data baca yang sering diminta ulang.
 *
 * - TTL: entri kedaluwarsa setelah `ttlMs`, lalu dimuat ulang saat diminta.
 * - Anti-stampede: permintaan serentak untuk kunci yang sama berbagi satu muatan.
 * - Hanya keberhasilan yang disimpan; galat selalu dicoba ulang pada permintaan berikutnya.
 * - Invalidasi: `hapus(kunci)` untuk satu entri, `hapusAwalan(awalan)` untuk satu kelompok,
 *   `kosongkan()` saat keluar atau ganti akun.
 *
 * Sengaja hanya di memori (bukan localStorage/sessionStorage): perangkat sekolah dipakai
 * bergantian dan data anak tidak boleh tertinggal di browser. Otorisasi tetap di RLS.
 */

type Entri<T> = {
  readonly muatan: Promise<T>
  /** Waktu kedaluwarsa (ms). Selama memuat, ini batas bagi peminta baru untuk ikut menunggu. */
  readonly kedaluwarsa: number
}

/** Muatan yang macet lebih lama dari ini tidak ditunggu peminta berikutnya; mereka memuat sendiri. */
const BATAS_IKUT_MENUNGGU_MS = 30_000

export type OpsiAmbil<T> = {
  readonly ttlMs: number
  /** Membatalkan penantian pemanggil ini saja, bukan muatan yang dibagi. */
  readonly signal?: AbortSignal
  /** Lewati entri yang ada dan muat ulang (mis. tombol "Coba lagi"). */
  readonly segarkan?: boolean
  /** Jawaban sementara (mis. peran `pending`) dipakai pemintanya, tetapi tidak disimpan. */
  readonly layakSimpan?: (nilai: T) => boolean
}

export type CacheKueri = {
  ambil<T>(kunci: string, loader: () => Promise<T>, opsi: OpsiAmbil<T>): Promise<T>
  hapus(kunci: string): void
  hapusAwalan(awalan: string): void
  kosongkan(): void
}

export type OpsiCache = {
  readonly now?: () => number
  /** Batas jumlah entri; entri tertua dibuang lebih dulu. Bawaan 200. */
  readonly maksEntri?: number
}

const galatAbort = () => new DOMException('Permintaan dibatalkan.', 'AbortError')

function denganSignal<T>(muatan: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return muatan
  if (signal.aborted) return Promise.reject(galatAbort())
  return new Promise<T>((resolve, reject) => {
    const batal = () => reject(galatAbort())
    signal.addEventListener('abort', batal, { once: true })
    muatan.then(
      value => { signal.removeEventListener('abort', batal); resolve(value) },
      error => { signal.removeEventListener('abort', batal); reject(error) },
    )
  })
}

export function buatCacheKueri(opsi: OpsiCache = {}): CacheKueri {
  const now = opsi.now ?? Date.now
  const maksEntri = opsi.maksEntri ?? 200
  const entri = new Map<string, Entri<unknown>>()

  const simpan = (kunci: string, nilai: Entri<unknown>) => {
    entri.delete(kunci)
    entri.set(kunci, nilai)
    while (entri.size > maksEntri) {
      const tertua = entri.keys().next().value
      if (tertua === undefined) break
      entri.delete(tertua)
    }
  }

  function ambil<T>(kunci: string, loader: () => Promise<T>, { ttlMs, signal, segarkan = false, layakSimpan = () => true }: OpsiAmbil<T>): Promise<T> {
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) return Promise.reject(new RangeError('TTL cache harus angka positif.'))
    if (signal?.aborted) return Promise.reject(galatAbort())

    const ada = entri.get(kunci) as Entri<T> | undefined
    const masihBerlaku = ada && ada.kedaluwarsa > now()
    if (ada && masihBerlaku && !segarkan) return denganSignal(ada.muatan, signal)

    const muatan = Promise.resolve().then(loader)
    const baru: Entri<T> = { muatan, kedaluwarsa: now() + BATAS_IKUT_MENUNGGU_MS }
    simpan(kunci, baru)
    muatan.then(
      value => {
        // Hanya simpan bila entri ini belum dihapus/diganti selama memuat.
        if (entri.get(kunci) !== baru) return
        if (layakSimpan(value)) simpan(kunci, { muatan: Promise.resolve(value), kedaluwarsa: now() + ttlMs })
        else entri.delete(kunci)
      },
      () => { if (entri.get(kunci) === baru) entri.delete(kunci) },
    )
    return denganSignal(muatan, signal)
  }

  return {
    ambil,
    hapus: kunci => { entri.delete(kunci) },
    hapusAwalan: awalan => { for (const kunci of [...entri.keys()]) if (kunci.startsWith(awalan)) entri.delete(kunci) },
    kosongkan: () => { entri.clear() },
  }
}

/** Cache bersama aplikasi. Dikosongkan oleh AuthProvider saat keluar, ganti akun, atau sesi naik lewat 2FA. */
export const cacheKueri: CacheKueri = buatCacheKueri()
