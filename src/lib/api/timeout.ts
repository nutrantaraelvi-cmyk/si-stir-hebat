import { pesanUntukPengguna } from './errors.ts'

/** Batas untuk REST, RPC dan Auth. Statement timeout bawaan Supabase (8 dtk) selesai lebih dulu. */
export const TIMEOUT_BAWAAN_MS = 15_000
/** Unggah/unduh berkas di Wi-Fi sekolah butuh waktu lebih lama. */
export const TIMEOUT_BERKAS_MS = 120_000

type Fetch = typeof fetch

export type OpsiTimeout = {
  /** Pilih batas (ms) dari URL permintaan. Bawaan: batasWaktuUntuk. */
  readonly batasMs?: (url: string) => number
  /** Perangkat sedang tanpa jaringan. Bawaan: navigator.onLine bernilai false. */
  readonly offline?: () => boolean
}

const perangkatOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false

export function batasWaktuUntuk(url: string): number {
  return url.includes('/storage/v1/') ? TIMEOUT_BERKAS_MS : TIMEOUT_BAWAAN_MS
}

function urlDari(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

function sinyalPemanggil(input: RequestInfo | URL, init?: RequestInit): AbortSignal | undefined {
  if (init?.signal) return init.signal
  return typeof input === 'object' && 'signal' in input ? input.signal : undefined
}

/**
 * supabase-js mengulang pembacaan yang gagal sampai tiga kali (jeda 1, 2, lalu 4 detik), kecuali galatnya
 * berkode ABORT_ERR. Batas waktu yang diulang menjadi empat kali 15 detik, dan perangkat offline tidak
 * tertolong pengulangan. Keduanya langsung dilaporkan agar halaman bisa menampilkan tombol coba lagi.
 */
function tanpaUlang<T>(error: T): T {
  return error instanceof Error ? Object.defineProperty(error, 'code', { value: 'ABORT_ERR', configurable: true }) : error
}

// supabase-js menampilkannya sebagai "TimeoutError: <pesan>", jadi pesan harus terbaca pengguna.
const galatTimeout = () => tanpaUlang(new DOMException(pesanUntukPengguna('timeout'), 'TimeoutError'))

/**
 * Bungkus fetch agar setiap permintaan punya batas waktu. Saat lewat batas, fetch ditolak dengan
 * DOMException `TimeoutError` (dipetakan ke ApiError 'timeout', dapat diulang). Pembatalan dari
 * pemanggil tetap menjadi `AbortError`. Batas hanya mencakup sampai header diterima.
 * Tidak memakai AbortSignal.any agar tetap jalan di Safari/Chrome lama di ponsel orang tua.
 */
export function buatFetchDenganTimeout(fetchAsli: Fetch, opsi: OpsiTimeout = {}): Fetch {
  const pilihBatas = opsi.batasMs ?? batasWaktuUntuk
  const offline = opsi.offline ?? perangkatOffline
  return async (input, init) => {
    const pemanggil = sinyalPemanggil(input, init)
    if (pemanggil?.aborted) throw pemanggil.reason
    const batas = pilihBatas(urlDari(input))
    const controller = new AbortController()
    const teruskan = () => controller.abort(pemanggil?.reason)
    pemanggil?.addEventListener('abort', teruskan, { once: true })
    let lewatBatas = false
    const timer = setTimeout(() => {
      lewatBatas = true
      controller.abort(galatTimeout())
    }, batas)
    try {
      return await fetchAsli(input, { ...init, signal: controller.signal })
    } catch (error) {
      // Mesin lama mengabaikan alasan abort dan menolak dengan AbortError biasa.
      if (lewatBatas && !pemanggil?.aborted) throw galatTimeout()
      throw offline() ? tanpaUlang(error) : error
    } finally {
      clearTimeout(timer)
      pemanggil?.removeEventListener('abort', teruskan)
    }
  }
}
