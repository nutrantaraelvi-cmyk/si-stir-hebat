import { formatSchoolDate } from '../../utils/date.ts'

// Agenda kalender sekolah (tabel school_calendar_events). Validasi di sini hanya untuk
// umpan balik cepat; CHECK dan RLS di database tetap penentu.

export type CalendarKind = 'hari_besar' | 'libur' | 'kegiatan' | 'akademik' | 'lainnya'

export type CalendarEvent = {
  id: string
  event_date: string
  end_date: string | null
  kind: CalendarKind
  title: string
  description: string
}

export type CalendarInput = { eventDate: string; endDate: string; kind: string; title: string; description: string }

export const calendarKindLabels: Record<CalendarKind, string> = {
  hari_besar: 'Hari besar', libur: 'Libur', kegiatan: 'Kegiatan', akademik: 'Akademik', lainnya: 'Lainnya',
}

export const calendarKindTones: Record<CalendarKind, 'danger' | 'warning' | 'success' | 'info' | 'neutral'> = {
  hari_besar: 'danger', libur: 'warning', kegiatan: 'success', akademik: 'info', lainnya: 'neutral',
}

const isKind = (value: string): value is CalendarKind => Object.hasOwn(calendarKindLabels, value)
const length = (value: string) => Array.from(value.trim()).length

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
}

export function validateCalendarEvent(input: CalendarInput): string {
  if (length(input.title) < 1) return 'Tulis nama agenda.'
  if (length(input.title) > 160) return 'Nama agenda paling panjang 160 karakter.'
  if (!isKind(input.kind)) return 'Pilih jenis agenda.'
  if (!isDate(input.eventDate)) return 'Isi tanggal mulai yang valid.'
  if (input.endDate && !isDate(input.endDate)) return 'Isi tanggal selesai yang valid.'
  if (input.endDate && input.endDate < input.eventDate) return 'Tanggal selesai tidak boleh mendahului tanggal mulai.'
  if (length(input.description) > 2000) return 'Keterangan paling panjang 2000 karakter.'
  return ''
}

/** Bulan `YYYY-MM` yang bergeser `delta` bulan. */
export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + delta, 1)).toISOString().slice(0, 7)
}

/** Tanggal pertama dan terakhir dari bulan `YYYY-MM`. */
export function monthRange(month: string): { first: string; last: string } {
  const [year, number] = month.split('-').map(Number)
  return { first: `${month}-01`, last: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) }
}

export const monthLabel = (month: string) => formatSchoolDate(`${month}-01`, { month: 'long', year: 'numeric' })

export function eventDateLabel(event: Pick<CalendarEvent, 'event_date' | 'end_date'>): string {
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } as const
  const start = formatSchoolDate(event.event_date, options)
  return event.end_date && event.end_date !== event.event_date ? `${start} sampai ${formatSchoolDate(event.end_date, options)}` : start
}

export function orderEvents(events: readonly CalendarEvent[]): CalendarEvent[] {
  return [...events].sort((a, b) => a.event_date.localeCompare(b.event_date) || a.title.localeCompare(b.title, 'id') || a.id.localeCompare(b.id))
}
