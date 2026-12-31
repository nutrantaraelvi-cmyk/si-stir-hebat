// Jam dinding sekolah. SDN 03 Wonosari (Boalemo, Gorontalo) memakai WITA:
// UTC+8 sepanjang tahun, tanpa DST. Semua tampilan tanggal/jam di aplikasi
// lewat modul ini agar tidak ada lagi zona yang ditulis langsung di komponen.
//
// "Hari ini" (held_on absensi/jurnal, batas tanggal 7 Kebiasaan, laporan wali)
// juga WITA dan wajib sama dengan trigger database (migration
// 20261224100000_school_day_wita). Bila zona ini berubah, ubah keduanya bersamaan.

export const SCHOOL_TIME_ZONE = 'Asia/Makassar'
export const SCHOOL_TIME_LABEL = 'WITA'
const SCHOOL_UTC_OFFSET = '+08:00'

const DAY_MS = 86_400_000

const isoDay = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: SCHOOL_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  const part = (type: string) => parts.find(value => value.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** Tanggal hari ini menurut jam WITA, format YYYY-MM-DD (sama dengan batas hari database). */
export function schoolToday(date = new Date()): string {
  return isoDay(date)
}

/** Tanggal sekolah yang bergeser `days` hari dari hari ini (negatif = mundur). */
export function schoolDateOffset(days: number, now = new Date()): string {
  const [year, month, day] = schoolToday(now).split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Nilai `<input type="datetime-local">` dibaca sebagai jam WITA. */
export function schoolLocalToIso(value: string): string | null {
  return value ? new Date(`${value}:00${SCHOOL_UTC_OFFSET}`).toISOString() : null
}

/** Jam saja, mis. "07.00". */
export function formatSchoolTime(value: string | Date): string {
  return new Date(value).toLocaleTimeString('id-ID', { timeZone: SCHOOL_TIME_ZONE, hour: '2-digit', minute: '2-digit' })
}

/** Tanggal panjang dari YYYY-MM-DD atau timestamp, mis. "23 Desember 2026". */
export function formatSchoolDate(value: string | Date, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }): string {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00${SCHOOL_UTC_OFFSET}`) : new Date(value)
  return date.toLocaleDateString('id-ID', { ...options, timeZone: SCHOOL_TIME_ZONE })
}

/** Tanggal dan jam, mis. "23/12/2026, 07.00.00". */
export function formatSchoolDateTime(value: string | Date, options: Intl.DateTimeFormatOptions = {}): string {
  return new Date(value).toLocaleString('id-ID', { ...options, timeZone: SCHOOL_TIME_ZONE })
}
