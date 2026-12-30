import { schoolDateOffset, schoolToday } from './date.ts'

/** Batas susulan absensi kelas dan jurnal; sama dengan trigger 20261230090200_late_attendance_and_journal. */
export const LATE_ENTRY_DAYS = 3
export const LATE_REASON_MAX = 300

export function earliestEntryDate(now = new Date()): string {
  return schoolDateOffset(-LATE_ENTRY_DAYS, now)
}

export function isLateEntry(heldOn: string, now = new Date()): boolean {
  return heldOn < schoolToday(now)
}

/** Pesan galat, atau teks kosong bila tanggal dan alasannya sah. */
export function validateEntryDate(heldOn: string, reason: string, now = new Date()): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(heldOn) || heldOn > schoolToday(now) || heldOn < earliestEntryDate(now)) {
    return `Pilih tanggal hari ini atau paling lama ${LATE_ENTRY_DAYS} hari ke belakang.`
  }
  const length = Array.from(reason.trim()).length
  return isLateEntry(heldOn, now) && (length < 5 || length > LATE_REASON_MAX)
    ? `Isi alasan susulan 5–${LATE_REASON_MAX} karakter.`
    : ''
}
