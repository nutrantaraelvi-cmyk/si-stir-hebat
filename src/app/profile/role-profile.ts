// Logika murni halaman profil per peran: teks, pintasan, dan ringkasan.
// Tidak mengimpor Supabase atau React agar dapat diuji dengan node --test.
// Pintasan hanya menyembunyikan tindakan yang tidak bermakna; RLS tetap penentu akses.

import {
  canAccessCommunication, canReadAbsenceReports, canReadAssessments, canReadAttendance, canReadAuditLog,
  canReadGuardianPortal, canReadHabits, canReadSchedules, canReadSupervision, canReadTeacherAttendance,
  canReadTeachingModules, canReadJournals, canManageRegistry, canReadAccountLinks, isAdministrator,
  canRequestDataChange, canReviewDataChanges,
} from '../../utils/permissions.ts'

export type ProfileRole = 'administrator' | 'principal' | 'teacher' | 'student' | 'parent'

export const isProfileRole = (role: string | null | undefined): role is ProfileRole =>
  role === 'administrator' || role === 'principal' || role === 'teacher' || role === 'student' || role === 'parent'

export type ProfileCopy = {
  /** Judul kartu data peran. */
  title: string
  /** Penjelasan singkat isi kartu. */
  lead: string
  /** Cara meminta perbaikan data yang dikelola sekolah. */
  changeNote: string
}

// Nada mengikuti docs/PANDUAN_PERSONA_RUANG.md: murid "kamu", wali "Bapak/Ibu".
export const profileCopy: Record<ProfileRole, ProfileCopy> = {
  administrator: {
    title: 'Ringkasan pengelolaan',
    lead: 'Data aktif yang menjadi tanggung jawab pengelolaan akun dan data dasar.',
    changeNote: 'Administrator mengelola akun dan data dasar, tetapi tidak otomatis menyetujui dokumen akademik.',
  },
  principal: {
    title: 'Ringkasan sekolah',
    lead: 'Gambaran data aktif sekolah untuk pemantauan dan tindak lanjut.',
    changeNote: 'Perubahan data dasar sekolah dilakukan oleh administrator atas permintaan Bapak/Ibu.',
  },
  teacher: {
    title: 'Identitas guru',
    lead: 'Data registri dan penugasan mengajar Anda pada tahun ajaran berjalan.',
    changeNote: 'Kode guru dan penugasan dikelola administrator. Bila ada yang keliru, ajukan koreksi kepada administrator sekolah.',
  },
  student: {
    title: 'Kartu muridku',
    lead: 'Ini data dirimu yang tercatat di sekolah.',
    changeNote: 'Data ini diatur oleh sekolah. Kalau ada yang salah, ajukan perubahan data atau beri tahu wali kelasmu ya.',
  },
  parent: {
    title: 'Ananda yang terhubung',
    lead: 'Daftar ananda yang sudah diverifikasi sekolah untuk akun Bapak/Ibu.',
    changeNote: 'Bila ada ananda yang belum tampil, Bapak/Ibu dapat menghubungi administrator sekolah untuk verifikasi hubungan wali.',
  },
}

export type ProfileLink = { to: string; label: string; hint: string }

type Candidate = ProfileLink & { allowed: (role: string) => boolean }

const candidates: Record<ProfileRole, Candidate[]> = {
  administrator: [
    { to: '/akun-sekolah', label: 'Akun sekolah', hint: 'Tetapkan peran akun baru', allowed: isAdministrator },
    { to: '/tautan-akun', label: 'Tautan akun', hint: 'Hubungkan akun dengan data guru, murid, wali', allowed: canReadAccountLinks },
    { to: '/perubahan-data', label: 'Perubahan data murid', hint: 'Tinjau pengajuan dari murid', allowed: canReviewDataChanges },
    { to: '/sekolah', label: 'Data sekolah', hint: 'Kelas, mapel, dan tahun ajaran', allowed: canManageRegistry },
    { to: '/audit', label: 'Log audit', hint: 'Riwayat aktivitas akun', allowed: canReadAuditLog },
  ],
  principal: [
    { to: '/supervisi', label: 'Supervisi', hint: 'Jadwal dan tindak lanjut supervisi', allowed: canReadSupervision },
    { to: '/modul-ajar', label: 'Modul ajar', hint: 'Tinjau perangkat ajar guru', allowed: canReadTeachingModules },
    { to: '/absensi-guru', label: 'Absensi guru', hint: 'Setujui koreksi kehadiran guru', allowed: canReadTeacherAttendance },
    { to: '/audit', label: 'Log audit', hint: 'Riwayat aktivitas akun', allowed: canReadAuditLog },
  ],
  teacher: [
    { to: '/jadwal', label: 'Jadwal mengajar', hint: 'Jadwal kelas sesuai penugasan', allowed: canReadSchedules },
    { to: '/absensi-guru', label: 'Absensi mandiri', hint: 'Catat datang dan pulang', allowed: canReadTeacherAttendance },
    { to: '/jurnal', label: 'Jurnal kegiatan', hint: 'Catatan mengajar harian', allowed: canReadJournals },
    { to: '/modul-ajar', label: 'Modul ajar', hint: 'Unggah dan pantau status', allowed: canReadTeachingModules },
  ],
  student: [
    { to: '/perubahan-data', label: 'Ajukan perubahan data', hint: 'Ada data dirimu yang salah?', allowed: canRequestDataChange },
    { to: '/jadwal', label: 'Jadwal pelajaran', hint: 'Lihat pelajaran hari ini', allowed: canReadSchedules },
    { to: '/tugas', label: 'Tugasku', hint: 'Kerjakan dan kirim tugas', allowed: canReadAssessments },
    { to: '/asesmen', label: 'Nilaiku', hint: 'Hasil yang sudah diumumkan', allowed: canReadAssessments },
    { to: '/absensi', label: 'Kehadiranku', hint: 'Catatan hadir di kelas', allowed: canReadAttendance },
  ],
  parent: [
    { to: '/ruang-orang-tua', label: 'Ruang orang tua', hint: 'Kehadiran ananda terbaru', allowed: canReadGuardianPortal },
    { to: '/laporan-ketidakhadiran', label: 'Laporan ketidakhadiran', hint: 'Kabarkan ananda sakit atau izin', allowed: canReadAbsenceReports },
    { to: '/kebiasaan', label: 'Kebiasaan ananda', hint: 'Catat kebiasaan baik di rumah', allowed: canReadHabits },
    { to: '/komunikasi', label: 'Komunikasi', hint: 'Pesan dengan guru', allowed: canAccessCommunication },
  ],
}

export function profileLinks(role: string | null | undefined): ProfileLink[] {
  if (!isProfileRole(role)) return []
  return candidates[role].filter(link => link.allowed(role)).map(({ to, label, hint }) => ({ to, label, hint }))
}

/** Dua huruf awal nama untuk avatar; jatuh ke email bila nama kosong. */
export function initialsOf(name: string | null | undefined, email?: string | null): string {
  const words = (name ?? '').trim().split(/\s+/u).filter(Boolean)
  if (words.length >= 2) return (Array.from(words[0])[0] + Array.from(words[words.length - 1])[0]).toLocaleUpperCase('id-ID')
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toLocaleUpperCase('id-ID')
  const local = (email ?? '').split('@')[0].replace(/[^\p{L}\p{N}]/gu, '')
  return local ? Array.from(local).slice(0, 2).join('').toLocaleUpperCase('id-ID') : '?'
}

export type AttendanceSummary = { total: number; present: number; sick: number; excused: number; absent: number; unfilled: number }

const statuses = ['present', 'sick', 'excused', 'absent'] as const

export function summarizeAttendance(records: readonly { status?: unknown }[] | null | undefined): AttendanceSummary {
  const summary: AttendanceSummary = { total: 0, present: 0, sick: 0, excused: 0, absent: 0, unfilled: 0 }
  for (const record of records ?? []) {
    summary.total += 1
    const status = statuses.find(value => value === record?.status)
    if (status) summary[status] += 1
    else summary.unfilled += 1
  }
  return summary
}

/** Nama relasi Supabase dapat berupa objek atau larik satu elemen. */
export function relationName(value: unknown): string | null {
  const item = Array.isArray(value) ? value[0] : value
  if (!item || typeof item !== 'object') return null
  const name = (item as { name?: unknown }).name
  return typeof name === 'string' && name.trim() ? name : null
}
