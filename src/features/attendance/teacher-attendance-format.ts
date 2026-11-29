import type { TeacherAttendanceCorrection } from './api/teacher-attendance'

export type CorrectionStatus = TeacherAttendanceCorrection['status']

export type CorrectionDraft = { request_id: string; attendance_on: string; proposed_check_in_at: string; proposed_check_out_at: string; reason: string }

export const statusLabels: Record<CorrectionStatus, string> = {
  pending: 'Menunggu persetujuan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
}

export function emptyDraft(): CorrectionDraft {
  return { request_id: crypto.randomUUID(), attendance_on: '', proposed_check_in_at: '', proposed_check_out_at: '', reason: '' }
}

export function jakartaDate(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
}

export function jakartaIso(value: string) {
  return value ? new Date(`${value}:00+07:00`).toISOString() : null
}

export function formatDate(value: string) {
  return new Date(`${value}T00:00:00+07:00`).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatTime(value: string | null) {
  return value ? new Date(value).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : '—'
}

export function formatMoment(value: string) {
  return new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'short' })
}
