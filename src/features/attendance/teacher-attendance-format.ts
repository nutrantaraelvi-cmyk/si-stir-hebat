import type { TeacherAttendanceCorrection } from './api/teacher-attendance'
import { formatSchoolDate, formatSchoolDateTime, formatSchoolTime, schoolDateOffset, schoolLocalToIso } from '../../utils/date.ts'

export type CorrectionStatus = TeacherAttendanceCorrection['status']

/** `check_in` dan `check_out` berupa jam WITA "HH:MM"; kosong berarti jam tercatat tidak diubah. */
export type CorrectionDraft = { request_id: string; attendance_on: string; check_in: string; check_out: string; reason: string }

export const statusLabels: Record<CorrectionStatus, string> = {
  pending: 'Menunggu persetujuan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
}

export const unknownTeacher = 'Nama guru tidak ditemukan'

// Kode yang berarti server sudah pasti menolak, jadi mengirim ulang isian yang sama percuma.
const rejections: Readonly<Record<'check_in' | 'check_out' | 'correction' | 'review', Readonly<Record<string, string>>>> = {
  check_in: { '23505': 'Absen masuk hari ini sudah tercatat.' },
  check_out: { P0002: 'Absen keluar tidak dicatat: Anda belum absen masuk hari ini atau sudah absen keluar.' },
  correction: { P0002: 'Hari itu belum punya catatan absensi, jadi usulan jam masuk wajib diisi.', '22023': 'Koreksi ditolak: jam keluar tidak boleh lebih awal dari jam masuk. Bandingkan usulan dengan jam yang tercatat.' },
  review: { '23505': 'Guru baru saja absen masuk pada hari itu. Muat ulang daftar, lalu putuskan lagi.', '23514': 'Koreksi ini tidak dapat disetujui: jam keluar menjadi lebih awal dari jam masuk. Tolak koreksi, lalu minta guru mengajukan ulang.' },
}

const unlinkedTeacher = 'Akun Anda belum terhubung dengan data guru yang aktif. Hubungi administrator sekolah; mencoba lagi tidak akan berhasil sebelum akun dihubungkan.'

/** Pesan bila server pasti menolak; undefined bila hasilnya belum diketahui dan aman dicoba lagi. */
export function rejectionMessage(action: keyof typeof rejections, error: unknown): string | undefined {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown }
  // 42501 lain (kode 2FA belum dimasukkan, sesi berakhir) hilang setelah masuk kembali.
  if (code === '42501' && message === 'Active teacher profile required') return unlinkedTeacher
  return typeof code === 'string' ? rejections[action][code] : undefined
}

type Proposal = Pick<TeacherAttendanceCorrection, 'attendance_on' | 'proposed_check_in_at' | 'proposed_check_out_at' | 'reason'>

/** false bila server mengembalikan kiriman pertama (ID permintaan sama), bukan isian yang sudah diubah guru. */
export function sameProposal(sent: Proposal, saved: Proposal) {
  const moment = (value: string | null) => value ? Date.parse(value) : null
  return sent.attendance_on === saved.attendance_on && sent.reason.trim() === saved.reason
    && moment(sent.proposed_check_in_at) === moment(saved.proposed_check_in_at)
    && moment(sent.proposed_check_out_at) === moment(saved.proposed_check_out_at)
}

export function emptyDraft(): CorrectionDraft {
  return { request_id: crypto.randomUUID(), attendance_on: '', check_in: '', check_out: '', reason: '' }
}

export function schoolDate(offsetDays = 0) {
  return schoolDateOffset(offsetDays)
}

/** Jam WITA "HH:MM" pada tanggal absensi; null bila jam dikosongkan. */
export function schoolMoment(day: string, time: string) {
  return time ? schoolLocalToIso(`${day}T${time}`) : null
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
