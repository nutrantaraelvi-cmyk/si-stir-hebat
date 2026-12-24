import type { TeacherAttendanceCorrection } from './api/teacher-attendance'
import { formatSchoolDate, formatSchoolDateTime, formatSchoolTime, schoolDateOffset, schoolLocalToIso } from '../../utils/date'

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

export function schoolDate(offsetDays = 0) {
  return schoolDateOffset(offsetDays)
}

export function schoolIso(value: string) {
  return schoolLocalToIso(value)
}

export function formatDate(value: string) {
  return formatSchoolDate(value)
}

export function formatTime(value: string | null) {
  return value ? formatSchoolTime(value) : '—'
}

export function formatMoment(value: string) {
  return formatSchoolDateTime(value, { dateStyle: 'medium', timeStyle: 'short' })
}
