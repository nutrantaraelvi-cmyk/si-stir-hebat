import type { followUp } from './supervision-labels'

export const scores = ['Perlu pembinaan intensif', 'Mulai berkembang', 'Berkembang sesuai harapan', 'Sangat baik']
export const indicators = {
  planning_score: 'Perencanaan pembelajaran',
  instruction_score: 'Pelaksanaan pembelajaran',
  assessment_score: 'Asesmen pembelajaran',
} as const
export type Teacher = { id: string; name: string }
export type Session = {
  id: string; stage: number; revision: number; teachers: { name: string } | null
  scheduled_on: string; focus: string; preparation: string
  planning_score: number | null; instruction_score: number | null; assessment_score: number | null
  observation_notes: string; reflection: string; feedback: string; follow_up_plan: string
  target_on: string | null; follow_up_status: keyof typeof followUp
  follow_up_evaluation: string; published_at: string | null
}

export const columns = 'id,stage,revision,teachers(name),scheduled_on,focus,preparation,planning_score,instruction_score,assessment_score,observation_notes,reflection,feedback,follow_up_plan,target_on,follow_up_status,follow_up_evaluation,published_at'

export function readForm(form: HTMLFormElement) {
  const payload: Record<string, string | number | null> = {}
  for (const [key, value] of new FormData(form)) {
    if (typeof value !== 'string') continue
    payload[key] = key.endsWith('_score') ? (value ? Number(value) : null)
      : key === 'target_on' ? value || null : value.trim()
  }
  return payload
}
