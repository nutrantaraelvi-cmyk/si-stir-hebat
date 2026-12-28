import type { SupabaseClient } from '@supabase/supabase-js'
import { normalisasiError } from '../../lib/api/index.ts'
import { monthRange, orderEvents, validateCalendarEvent, type CalendarEvent, type CalendarInput } from './calendar-model.ts'

const columns = 'id,event_date,end_date,kind,title,description'
export const CALENDAR_LIMIT = 200

/** Agenda yang menyentuh bulan `YYYY-MM`, termasuk yang dimulai pada bulan sebelumnya. */
export async function daftarAgenda(client: SupabaseClient, month: string, signal: AbortSignal): Promise<{ items: CalendarEvent[]; truncated: boolean }> {
  const { first, last } = monthRange(month)
  const agenda = () => client.from('school_calendar_events').select(columns)
  const results = await Promise.all([
    agenda().gte('event_date', first).lte('event_date', last).order('event_date').order('id').limit(CALENDAR_LIMIT + 1).abortSignal(signal),
    agenda().lt('event_date', first).gte('end_date', first).order('event_date').order('id').limit(CALENDAR_LIMIT + 1).abortSignal(signal),
  ])
  for (const { error } of results) if (error) throw normalisasiError(error)
  const lists = results.map(({ data }) => (data ?? []) as CalendarEvent[])
  return { items: orderEvents(lists.flatMap(list => list.slice(0, CALENDAR_LIMIT))), truncated: lists.some(list => list.length > CALENDAR_LIMIT) }
}

/** Menambah agenda (`id` null) atau mengubah yang sudah ada. */
export async function simpanAgenda(client: SupabaseClient, id: string | null, input: CalendarInput): Promise<void> {
  const invalid = validateCalendarEvent(input)
  if (invalid) throw new Error(invalid)
  const row = {
    event_date: input.eventDate, end_date: input.endDate || null, kind: input.kind,
    title: input.title.trim(), description: input.description.trim(),
  }
  const table = client.from('school_calendar_events')
  const { error } = await (id === null ? table.insert(row).select('id').single() : table.update(row).eq('id', id).select('id').single())
  if (error) throw normalisasiError(error, { pesan: { not_found: 'Agenda ini sudah dihapus. Muat ulang kalender.' } })
}

export async function hapusAgenda(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc('delete_school_calendar_event', { target_id: id })
  if (error) throw normalisasiError(error, { pesan: { conflict: 'Agenda ini sudah dihapus. Muat ulang kalender.' } })
}
