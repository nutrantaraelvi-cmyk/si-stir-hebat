import type { SupabaseClient } from '@supabase/supabase-js'
import { ambilRujukan } from '../../lib/api/school-references.ts'
import { hasMoreReferences, referenceLimit } from '../../utils/references.ts'

export type PilihanJurnal = { id: string; label: string }
const MAKS_TAHUN = 200

/** Penugasan aktif milik guru ini sebagai pilihan formulir jurnal. RLS tetap menjadi keputusan akhir. */
export function pilihanPenugasanJurnal(client: SupabaseClient, userId: string): Promise<{ choices: PilihanJurnal[]; truncated: boolean }> {
  return ambilRujukan('jurnal', userId, async () => {
    const [teacher, assignments, classes, subjects, years] = await Promise.all([
      client.from('teachers').select('id').eq('profile_id', userId).eq('is_active', true).maybeSingle(),
      client.from('teacher_assignments').select('id,teacher_id,class_id,subject_id', { count: 'exact' }).eq('is_active', true).limit(referenceLimit),
      client.from('school_classes').select('id,name,academic_year_id', { count: 'exact' }).eq('is_active', true).limit(referenceLimit),
      client.from('subjects').select('id,name', { count: 'exact' }).eq('is_active', true).limit(referenceLimit),
      client.from('academic_years').select('id,name').limit(MAKS_TAHUN + 1),
    ])
    for (const result of [teacher, assignments, classes, subjects, years]) if (result.error) throw result.error
    const choices = (assignments.data ?? []).filter(item => item.teacher_id === teacher.data?.id).flatMap(item => {
      const classroom = classes.data?.find(row => row.id === item.class_id)
      const subject = subjects.data?.find(row => row.id === item.subject_id)
      const year = years.data?.find(row => row.id === classroom?.academic_year_id)?.name ?? 'Tahun tidak tersedia'
      return classroom && subject ? [{ id: item.id, label: `${classroom.name} · ${subject.name} · ${year}` }] : []
    })
    return {
      choices: choices.sort((a, b) => a.label.localeCompare(b.label, 'id')),
      truncated: [assignments, classes, subjects].some(result => hasMoreReferences(result)) || (years.data?.length ?? 0) > MAKS_TAHUN,
    }
  }, { adaIsi: hasil => hasil.choices.length > 0 })
}
