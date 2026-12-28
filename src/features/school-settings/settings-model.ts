// Pengaturan sekolah: KKM, status absensi guru, jenis dokumen guru, dan masa simpan data.
// Validasi di sini hanya untuk umpan balik cepat; CHECK dan RLS di database tetap penentu.

export type DocumentTypeCategory = 'perencanaan' | 'pembelajaran' | 'penilaian' | 'administrasi' | 'lainnya'
export const documentTypeCategoryLabels: Record<DocumentTypeCategory, string> = {
  perencanaan: 'Perencanaan', pembelajaran: 'Pembelajaran', penilaian: 'Penilaian', administrasi: 'Administrasi', lainnya: 'Lainnya',
}

/** Satu baris daftar pilihan. `category` kosong untuk daftar tanpa kategori. */
export type ReferenceItem = { id: string; name: string; category: string; isActive: boolean }
export type ReferenceInput = Omit<ReferenceItem, 'id'>

export type RetentionCategory = 'registry' | 'attendance' | 'grades' | 'journals' | 'audit' | 'communications' | 'supervision_evidence'
export type RetentionUnit = 'academic_years' | 'calendar_years'
export type RetentionAction = 'delete' | 'archive' | 'retain'
export type RetentionPolicy = { category: RetentionCategory; retention_years: number; retention_unit: RetentionUnit; action: RetentionAction }
export type RetentionInput = { years: number; unit: RetentionUnit; action: RetentionAction }

export const retentionCategoryLabels: Record<RetentionCategory, string> = {
  registry: 'Data guru dan siswa', attendance: 'Absensi', grades: 'Nilai', journals: 'Jurnal mengajar',
  audit: 'Log audit', communications: 'Pesan guru dan wali', supervision_evidence: 'Bukti supervisi',
}
export const retentionUnitLabels: Record<RetentionUnit, string> = { academic_years: 'tahun ajaran', calendar_years: 'tahun kalender' }
export const retentionActionLabels: Record<RetentionAction, string> = { delete: 'Dihapus', archive: 'Diarsipkan', retain: 'Tetap disimpan' }

const length = (value: string) => Array.from(value.trim()).length

/** Angka KKM dari isian formulir; menerima koma desimal. `null` bila tidak sah. */
export function parseKkm(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(text)) return null
  const kkm = Number(text)
  return kkm <= 100 ? kkm : null
}

export function validateReference(input: ReferenceInput, maxLength: number, withCategory: boolean): string {
  if (length(input.name) < 1) return 'Tulis namanya.'
  if (length(input.name) > maxLength) return `Nama paling panjang ${maxLength} karakter.`
  if (withCategory && !Object.hasOwn(documentTypeCategoryLabels, input.category)) return 'Pilih kategori.'
  return ''
}

/** Lama simpan dari isian formulir; bilangan bulat 0-100. `null` bila tidak sah. */
export function parseRetentionYears(value: string): number | null {
  const text = value.trim()
  return /^\d{1,3}$/.test(text) && Number(text) <= 100 ? Number(text) : null
}

/** Kode status dibuat dari namanya: "Cuti bersama" menjadi `cuti_bersama`. */
export function statusCode(name: string): string {
  const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  return (/^[a-z]/.test(slug) ? slug : `status_${slug}`).slice(0, 40).replace(/_+$/, '')
}
