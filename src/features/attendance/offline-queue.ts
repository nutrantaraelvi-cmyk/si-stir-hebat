import type { AttendanceChange, SavedMark } from './attendance-model.ts'

// PRD 5.4D dan 8.2: absensi dapat dicatat saat koneksi terputus. Perubahan
// disimpan di perangkat per akun, ditandai "belum tersinkron", lalu dikirim
// ulang lewat RPC yang sama sehingga otorisasi dan validasi server tetap berlaku.
// Revisi per catatan menjadi pendeteksi duplikasi/konflik saat sinkronisasi.

export type QueuedAttendance = {
  id: string
  sessionId: string
  sessionLabel: string
  changes: AttendanceChange[]
  queuedAt: string
  state: 'pending' | 'conflict' | 'rejected'
}

export type SyncOutcome = 'synced' | 'duplicate' | 'conflict' | 'rejected' | 'retry'

/** `changes` adalah perubahan yang belum tersimpan di server. */
export type SyncResult = { outcome: SyncOutcome; changes: AttendanceChange[] }

type ErrorLike = { code?: unknown; message?: unknown } | null | undefined

const keyFor = (userId: string) => `si-stir:absensi-offline:${userId}`
const MAX_ENTRIES = 50

function storage(): Storage | undefined {
  try { return typeof window === 'undefined' ? undefined : window.localStorage } catch { return undefined }
}

function isChange(value: unknown): value is AttendanceChange {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.status === 'string' && Number.isInteger(item.revision) && typeof item.reason === 'string'
}

export function parseQueue(raw: string | null): QueuedAttendance[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.filter((entry): entry is QueuedAttendance => Boolean(entry) && typeof entry === 'object'
      && typeof entry.id === 'string' && typeof entry.sessionId === 'string' && entry.sessionId.trim() !== '' && typeof entry.sessionLabel === 'string'
      && typeof entry.queuedAt === 'string' && ['pending', 'conflict', 'rejected'].includes(entry.state)
      && Array.isArray(entry.changes) && entry.changes.length > 0 && entry.changes.every(isChange))
  } catch { return [] }
}

export function readQueue(userId: string): QueuedAttendance[] {
  return parseQueue(storage()?.getItem(keyFor(userId)) ?? null)
}

export function writeQueue(userId: string, entries: QueuedAttendance[]) {
  const store = storage()
  if (!store) throw new Error('Penyimpanan perangkat tidak tersedia.')
  if (entries.length === 0) store.removeItem(keyFor(userId))
  else store.setItem(keyFor(userId), JSON.stringify(entries))
}

/**
 * Satu sesi hanya punya satu entri menunggu: tanda terbaru menggantikan tanda lama siswa itu.
 * ID-nya baru, agar sinkronisasi yang sedang mengirim entri lama tidak menghapus gabungannya.
 */
export function enqueueAttendance(userId: string, entry: Omit<QueuedAttendance, 'id' | 'queuedAt' | 'state'>, now = new Date()): QueuedAttendance {
  const queue = readQueue(userId)
  const waiting = queue.filter(item => item.state === 'pending' && item.sessionId === entry.sessionId)
  const others = queue.filter(item => !waiting.includes(item))
  if (others.length >= MAX_ENTRIES) throw new Error('Antrean offline penuh. Sinkronkan dulu sebelum mencatat lagi.')
  const latest = new Map([...waiting, entry].flatMap(item => item.changes).map(change => [change.id, change]))
  const queued: QueuedAttendance = { ...entry, changes: [...latest.values()], id: crypto.randomUUID(), queuedAt: now.toISOString(), state: 'pending' }
  writeQueue(userId, [...others, queued])
  return queued
}

export function isNetworkFailure(error: ErrorLike, online = typeof navigator === 'undefined' || navigator.onLine !== false): boolean {
  if (!online) return true
  if (!error) return false
  const code = typeof error.code === 'string' ? error.code : ''
  const message = typeof error.message === 'string' ? error.message : ''
  // TimeoutError: batas waktu klien (src/lib/api/timeout.ts). Aman diulang karena revisi mendeteksi duplikat.
  return code === '' && /failed to fetch|networkerror|load failed|network request failed|fetch failed|^TimeoutError\b/i.test(message)
}

// Server belum sempat menilai isi entri: koneksi, sumber daya, atau batas waktu database
// (kelas 08, 53, 57, 58, XX), kunci bentrok (40P01, 55P03), PostgREST tidak tersambung ke
// database (PGRST0xx), dan sesi tidak berlaku (PGRST3xx).
const temporaryCodes = /^(08|53|57|58|XX|40P01|55P03|PGRST0|PGRST3)/

// Entri yang dicap ditolak tidak pernah dikirim lagi, jadi galat sementara harus tetap menunggu.
function isTemporaryFailure(error: NonNullable<ErrorLike>, online?: boolean): boolean {
  if (isNetworkFailure(error, online)) return true
  // Halaman galat gateway (mis. 502/522) tidak membawa kode Postgres atau PostgREST.
  if (typeof error.code !== 'string' || error.code === '') return true
  // 42501 dari fungsi absensi berarti penugasan tidak ada. Dua 42501 lain hilang setelah
  // masuk kembali: kode 2FA belum dimasukkan, dan permintaan yang terkirim tanpa sesi
  // karena supabase-js memakai kunci publik saat perpanjangan sesi gagal.
  if (error.code === '42501') return /^(mfa_required$|permission denied for function )/.test(String(error.message))
  return temporaryCodes.test(error.code)
}

export function classifySync(error: ErrorLike, online?: boolean): Exclude<SyncOutcome, 'duplicate'> {
  if (!error) return 'synced'
  if (isTemporaryFailure(error, online)) return 'retry'
  return error.code === '40001' ? 'conflict' : 'rejected'
}

/**
 * Mengirim satu entri. Server menolak seluruh kiriman bila satu revisi saja sudah berubah,
 * padahal bisa jadi sebagian sudah tercatat (jawabannya hilang) dan sisanya masih sah. Jadi
 * setelah 40001 hanya siswa yang memang diubah orang lain yang ditinggalkan sebagai konflik.
 */
export async function syncEntry(
  changes: AttendanceChange[],
  send: (changes: AttendanceChange[]) => Promise<ErrorLike>,
  read: (ids: string[]) => Promise<Record<string, SavedMark>>,
): Promise<SyncResult> {
  const first = classifySync(await send(changes))
  if (first !== 'conflict') return { outcome: first, changes: first === 'synced' ? [] : changes }
  const saved = await read(changes.map(change => change.id)).catch(() => undefined)
  if (!saved) return { outcome: 'retry', changes }

  const open = changes.filter(change => saved[change.id]?.status !== change.status)
  const unchanged = (change: AttendanceChange) => saved[change.id]?.revision === change.revision
  const valid = open.filter(unchanged)
  if (!open.length) return { outcome: 'duplicate', changes: [] }
  const second = valid.length ? classifySync(await send(valid)) : 'synced'
  if (second === 'retry') return { outcome: 'retry', changes }
  if (second !== 'synced') return { outcome: second, changes: open }
  const conflicting = open.filter(change => !unchanged(change))
  return { outcome: conflicting.length ? 'conflict' : 'synced', changes: conflicting }
}
