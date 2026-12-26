export type ApiErrorCode =
  | 'invalid_input' | 'invalid_response' | 'unauthenticated' | 'forbidden' | 'not_found'
  | 'conflict' | 'rate_limited' | 'network' | 'timeout' | 'server' | 'aborted' | 'unknown'

const pesanBawaan: Readonly<Record<ApiErrorCode, string>> = {
  invalid_input: 'Isian belum sesuai. Periksa lagi lalu coba kirim.',
  invalid_response: 'Data dari server tidak sesuai. Muat ulang halaman.',
  unauthenticated: 'Sesi Anda sudah berakhir. Silakan masuk kembali.',
  forbidden: 'Akun ini tidak dapat melakukan tindakan tersebut.',
  not_found: 'Data tidak ditemukan atau sudah tidak tersedia.',
  conflict: 'Data ini sudah berubah. Muat ulang lalu coba lagi.',
  rate_limited: 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  network: 'Tidak ada koneksi ke server. Periksa internet lalu coba lagi.',
  timeout: 'Server terlalu lama merespons. Silakan coba lagi.',
  server: 'Server sedang bermasalah. Silakan coba lagi sebentar lagi.',
  aborted: 'Permintaan dibatalkan.',
  unknown: 'Permintaan belum berhasil. Silakan coba lagi.',
}

const kodeDapatDiulang: ReadonlySet<ApiErrorCode> = new Set(['network', 'timeout', 'server', 'rate_limited'])

export function pesanUntukPengguna(code: ApiErrorCode): string {
  return pesanBawaan[code]
}

/** Galat API yang aman ditampilkan: `message` untuk pengguna, detail mentah hanya di `cause`. */
export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly retryable: boolean

  constructor(code: ApiErrorCode, message?: string, options?: { cause?: unknown }) {
    super(message ?? pesanBawaan[code], options)
    this.name = 'ApiError'
    this.code = code
    this.retryable = kodeDapatDiulang.has(code)
  }
}

const kodeSql: Readonly<Record<string, ApiErrorCode>> = {
  '42501': 'forbidden',
  PGRST301: 'unauthenticated', PGRST302: 'unauthenticated', PGRST303: 'unauthenticated',
  PGRST116: 'not_found',
  '23505': 'conflict', '40001': 'conflict',
  '23514': 'invalid_input', '23502': 'invalid_input', '23503': 'invalid_input', '22P02': 'invalid_input',
  '22001': 'invalid_input', '22023': 'invalid_input', P0001: 'invalid_input', '55000': 'invalid_input',
  '57014': 'timeout',
  PGRST000: 'server', PGRST001: 'server', PGRST002: 'server', XX000: 'server',
}

function kodeStatus(status: number): ApiErrorCode | null {
  // supabase-js memberi status 0 bila permintaan tidak pernah sampai ke server.
  if (status === 0) return 'network'
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'conflict'
  if (status === 429) return 'rate_limited'
  if (status === 408 || status === 504) return 'timeout'
  if (status >= 500 && status <= 599) return 'server'
  return null
}

const polaJaringan = /failed to fetch|networkerror|load failed|network request failed|fetch failed/i

type ErrorLike = { name?: unknown; message?: unknown; code?: unknown; status?: unknown }

function teks(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function klasifikasi(error: ErrorLike, online: boolean): { code: ApiErrorCode; sqlCode: string } {
  const sqlCode = teks(error.code)
  const message = teks(error.message)
  if (error.name === 'AbortError' || /^AbortError\b/.test(message)) return { code: 'aborted', sqlCode }
  if (error.name === 'TimeoutError' || /^TimeoutError\b/.test(message)) return { code: 'timeout', sqlCode }
  if (!online) return { code: 'network', sqlCode }
  const dariSql = kodeSql[sqlCode]
  if (dariSql) return { code: dariSql, sqlCode }
  const dariStatus = typeof error.status === 'number' ? kodeStatus(error.status) : null
  if (dariStatus) return { code: dariStatus, sqlCode }
  if (polaJaringan.test(message)) return { code: 'network', sqlCode }
  return { code: 'unknown', sqlCode }
}

export type OpsiNormalisasi = {
  /** Pesan khusus domain, dikunci dengan kode SQL (misal '23505') atau ApiErrorCode. */
  readonly pesan?: Readonly<Partial<Record<string, string>>>
  /** Status koneksi perangkat; isi dengan navigator.onLine dari lapisan UI. */
  readonly online?: boolean
}

/** Ubah galat apa pun dari Supabase, fetch atau validasi menjadi ApiError. */
export function normalisasiError(error: unknown, opsi: OpsiNormalisasi = {}): ApiError {
  if (error instanceof ApiError) return error
  const objek: ErrorLike = typeof error === 'object' && error !== null ? error as ErrorLike : {}
  const { code, sqlCode } = klasifikasi(objek, opsi.online ?? true)
  const pesan = (sqlCode && opsi.pesan?.[sqlCode]) || opsi.pesan?.[code] || undefined
  return new ApiError(code, pesan, { cause: error })
}
