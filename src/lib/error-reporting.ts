// Pelaporan galat dari browser ke tabel client_errors (migration
// 20261224110000_privacy_consent_and_client_errors). Modul ini murni: tidak
// mengimpor Supabase agar dapat dites di Node. Data anak tidak boleh ikut
// terkirim, jadi teks disamarkan sebelum dikirim dan URL hanya dikirim sebagai
// path tanpa query, hash, atau ID.

export type ErrorSource = 'boundary' | 'window' | 'promise'

export type ClientErrorReport = {
  message: string
  stack: string
  path: string
  source: ErrorSource
}

export type ReportError = (error: unknown, source: ErrorSource, href: string) => Promise<boolean>

export const MESSAGE_LIMIT = 500
export const STACK_LIMIT = 4000
export const PATH_LIMIT = 200

// Tanpa "/" dan ":" agar baris stack Safari dan Firefox (nama@https://…) tetap utuh.
const EMAIL = /[^\s@/:]+(?:@|%40)[^\s@/:]+\.[^\s@/:]+/g
const TOKEN = /eyJ[\w-]+\.[\w-]+\.[\w-]*/g
// Grup pertama adalah posisi :baris:kolom di stack, yang tidak disamarkan.
const LONG_NUMBER = /(:\d{1,7}:\d{1,7}\b)|\d(?:[ .-]?\d){5,}/g
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function scrubText(text: string, limit: number): string {
  return text.replace(TOKEN, '[token]').replace(EMAIL, '[email]')
    .replace(LONG_NUMBER, (_match, position?: string) => position ?? '[angka]').slice(0, limit)
}

export function sanitizePath(href: string): string {
  let pathname: string
  try { pathname = new URL(href, 'https://aplikasi.invalid').pathname } catch { return '/' }
  const segments = pathname.split('/').map(segment => {
    if (UUID.test(segment)) return ':id'
    if (/^\d+$/.test(segment)) return ':n'
    return segment
  })
  return segments.join('/').slice(0, PATH_LIMIT)
}

export function errorParts(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) return { message: error.message || error.name, stack: error.stack ?? '' }
  if (typeof error === 'string' && error) return { message: error, stack: '' }
  // Galat Supabase berupa objek biasa: { message, code, … }.
  const { message, code } = Object(error) as { message?: unknown; code?: unknown }
  if (typeof message === 'string' && message) return { message: typeof code === 'string' && code ? `${code}: ${message}` : message, stack: '' }
  return { message: 'Galat tidak dikenal', stack: '' }
}

type ReporterOptions = {
  send: (report: ClientErrorReport) => Promise<void>
  maxPerSession?: number
  dedupeMs?: number
  now?: () => number
}

export function createErrorReporter({ send, maxPerSession = 10, dedupeMs = 60_000, now = Date.now }: ReporterOptions): ReportError {
  let sentCount = 0
  let recent = new Map<string, number>()

  return async (error, source, href) => {
    if (sentCount >= maxPerSession) return false
    const parts = errorParts(error)
    const report: ClientErrorReport = {
      message: scrubText(parts.message, MESSAGE_LIMIT),
      stack: scrubText(parts.stack, STACK_LIMIT),
      path: sanitizePath(href),
      source,
    }
    const key = `${report.source}|${report.path}|${report.message}`
    const time = now()
    const last = recent.get(key)
    if (last !== undefined && time - last < dedupeMs) return false
    const entry: [string, number] = [key, time]
    recent = new Map([...recent, entry].slice(-50))
    sentCount += 1
    try {
      await send(report)
      return true
    } catch {
      // Pelaporan galat tidak boleh memicu galat baru. Yang gagal tidak memakan jatah.
      sentCount -= 1
      return false
    }
  }
}

type ErrorLikeEvent = Event & { error?: unknown; message?: string; reason?: unknown }

export function installGlobalErrorReporting(target: EventTarget, report: ReportError, currentHref: () => string): () => void {
  const onError = (event: Event) => {
    const { error, message } = event as ErrorLikeEvent
    void report(error ?? message, 'window', currentHref())
  }
  const onRejection = (event: Event) => {
    void report((event as ErrorLikeEvent).reason, 'promise', currentHref())
  }
  target.addEventListener('error', onError)
  target.addEventListener('unhandledrejection', onRejection)
  return () => {
    target.removeEventListener('error', onError)
    target.removeEventListener('unhandledrejection', onRejection)
  }
}
