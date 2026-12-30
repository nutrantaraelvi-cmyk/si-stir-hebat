// Batas percobaan login di sisi browser. Ini lapisan UX di atas batas server
// Supabase ([auth.rate_limit] sign_in_sign_ups di supabase/config.toml), bukan
// pengganti: penyerang bisa melewati localStorage, server tidak.
export const FREE_ATTEMPTS = 5
export const BASE_LOCK_MS = 30 * 1000
export const MAX_LOCK_MS = 15 * 60 * 1000
export const SERVER_LOCK_MS = 60 * 1000
const KEY = 'si-stir:login-throttle'

export type ThrottleState = { failures: number, lockedUntil: number }
const empty: ThrottleState = { failures: 0, lockedUntil: 0 }

// Gagal ke-1..5 bebas; mulai gagal ke-5 terkunci 30 dtk, lalu berlipat dua s.d. 15 menit.
export function registerFailure(state: ThrottleState, now: number): ThrottleState {
  const failures = state.failures + 1
  if (failures < FREE_ATTEMPTS) return { failures, lockedUntil: 0 }
  const lock = Math.min(BASE_LOCK_MS * 2 ** (failures - FREE_ATTEMPTS), MAX_LOCK_MS)
  return { failures, lockedUntil: now + lock }
}

export function registerServerLimit(state: ThrottleState, now: number): ThrottleState {
  return { failures: state.failures, lockedUntil: Math.max(state.lockedUntil, now + SERVER_LOCK_MS) }
}

export function remainingLockMs(state: ThrottleState, now: number): number {
  return Math.max(0, state.lockedUntil - now)
}

export function isRateLimitError(error: { status?: number, code?: string, message?: string }): boolean {
  return error.status === 429 || error.code === 'over_request_rate_limit' || /rate limit|too many requests/i.test(error.message ?? '')
}

type LoginError = { name?: string, status?: number, code?: string, message?: string }

/** Hanya email/kata sandi yang salah yang dihitung menuju kunci; gangguan lain bukan kesalahan pengguna. */
export function isWrongPassword(error: LoginError): boolean {
  return error.code === 'invalid_credentials' || (!error.code && /invalid login credentials/i.test(error.message ?? ''))
}

// supabase-js mengembalikan (bukan melempar) galat jaringan, jadi blok catch di form tidak pernah menerimanya.
export function loginProblemMessage(error: LoginError): string {
  if (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500) {
    return 'Koneksi ke server bermasalah. Kata sandi Anda belum diperiksa; coba lagi sebentar lagi.'
  }
  if (error.code === 'email_not_confirmed') return 'Email akun ini belum dikonfirmasi. Buka tautan konfirmasi di email Anda, atau hubungi administrator sekolah.'
  if (error.code === 'captcha_failed') return 'Pemeriksaan keamanan gagal. Ulangi pemeriksaannya, lalu masuk lagi.'
  if (error.code === 'user_banned') return 'Akun ini sedang dinonaktifkan. Hubungi administrator sekolah.'
  return 'Belum dapat masuk karena gangguan pada layanan. Coba lagi, atau hubungi administrator sekolah.'
}

export function formatWait(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  if (seconds < 60) return `${seconds} detik`
  const minutes = Math.floor(seconds / 60), rest = seconds % 60
  return rest ? `${minutes} menit ${rest} detik` : `${minutes} menit`
}

export function readThrottle(): ThrottleState {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<ThrottleState> | null
    const failures = Number(parsed?.failures), lockedUntil = Number(parsed?.lockedUntil)
    return Number.isFinite(failures) && failures >= 0 && Number.isFinite(lockedUntil) ? { failures, lockedUntil } : empty
  } catch { return empty }
}

export function writeThrottle(state: ThrottleState) {
  try {
    if (state.failures === 0 && state.lockedUntil === 0) window.localStorage.removeItem(KEY)
    else window.localStorage.setItem(KEY, JSON.stringify(state))
  } catch { /* mode privat: batas tetap berlaku selama halaman terbuka */ }
}

export function clearThrottle() { writeThrottle(empty) }
