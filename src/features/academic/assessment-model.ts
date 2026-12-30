import { labelKetuntasan } from '../../lib/kkm.ts'

export const assessmentTypes = {
  formative: 'Formatif', summative: 'Sumatif', project: 'Proyek',
  practical: 'Praktik/keterampilan', character: 'Sikap dan karakter',
} as const

export type Assessment = {
  id: string; title: string; assessment_type: keyof typeof assessmentTypes; held_on: string
  maximum_score: number; class_name: string; subject_name: string; status: 'draft' | 'published'
  revision: number; student_count: number; graded_count: number
}
export type AssessmentResult = {
  id: string; student_code: string; student_name: string; score: number | null; not_participating: boolean; feedback: string; revision: number
}
export const assessmentFields = 'id,title,assessment_type,held_on,maximum_score,class_name,subject_name,status,revision,student_count,graded_count'
export const resultFields = 'id,student_code,student_name,score,not_participating,feedback,revision'

export const notParticipatingLabel = 'Tidak ikut'

/** Status KKM, dengan "Tidak ikut" dibedakan dari "Belum dinilai". */
export function resultStatus(row: { score: number | null; not_participating?: boolean }, maximum: number): string {
  return row.not_participating ? notParticipatingLabel : labelKetuntasan(row.score, maximum)
}

export function parseScore(value: string, maximum: number): number | null | undefined {
  if (!value.trim()) return null
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) return undefined
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 && number <= maximum ? number : undefined
}
