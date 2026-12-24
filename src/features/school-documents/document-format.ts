import type { DocumentCategory, SchoolDocumentCategory, SchoolDocumentStatus } from './api'
import { formatSchoolDateTime } from '../../utils/date'

export const statusLabels: Record<SchoolDocumentStatus, string> = {
  draft: 'Draf',
  submitted: 'Menunggu persetujuan',
  approved: 'Disetujui',
  needs_revision: 'Perlu revisi',
  archived: 'Diarsipkan',
}

export const fallbackCategories: SchoolDocumentCategory[] = [
  { key: 'ksp', label: 'Kurikulum Satuan Pendidikan (KSP)', is_active: true },
  { key: 'rkt', label: 'Rencana Kerja Tahunan (RKT)', is_active: true },
  { key: 'rkas', label: 'Rencana Kegiatan dan Anggaran (RKAS)', is_active: true },
  { key: 'sk', label: 'Surat Keputusan (SK)', is_active: true },
  { key: 'administration', label: 'Administrasi sekolah', is_active: true },
  { key: 'other', label: 'Dokumen lain', is_active: true },
]

export const acceptedFiles = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx'
export const maxFileHelp = 'PDF, JPEG, PNG, DOCX, atau XLSX; maksimal 10 MB.'

export function formatDate(value: string) {
  return formatSchoolDateTime(value, { dateStyle: 'medium', timeStyle: 'short' })
}

export function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function originalFileName(filePath: string) {
  return (filePath.split('/').pop() ?? 'dokumen').replace(/^[0-9a-f-]{36}-/i, '') || 'dokumen'
}

export function categoryLabel(categories: SchoolDocumentCategory[], key: DocumentCategory) {
  return categories.find(category => category.key === key)?.label ?? key.toUpperCase()
}
