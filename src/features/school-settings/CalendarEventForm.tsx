import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ErrorNotice } from '../../components/ui/Feedback'
import { supabase } from '../../lib/supabase'
import { simpanAgenda } from './calendar-api'
import { calendarKindLabels, validateCalendarEvent, type CalendarEvent, type CalendarInput } from './calendar-model'
import { pesanGalat } from './use-loaded'

function initialInput(event: CalendarEvent | null, defaultDate: string): CalendarInput {
  return event
    ? { eventDate: event.event_date, endDate: event.end_date ?? '', kind: event.kind, title: event.title, description: event.description }
    : { eventDate: defaultDate, endDate: '', kind: 'kegiatan', title: '', description: '' }
}

/** Menambah (`event` null) atau mengubah satu agenda. */
export function CalendarEventForm({ event, defaultDate, onSaved, onCancel }: { event: CalendarEvent | null; defaultDate: string; onSaved: (month: string) => void; onCancel: () => void }) {
  const [input, setInput] = useState(() => initialInput(event, defaultDate))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => { titleRef.current?.focus() }, [])
  const update = (key: keyof CalendarInput, value: string) => setInput(current => ({ ...current, [key]: value }))

  async function submit(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault()
    if (saving || !supabase) return
    const invalid = validateCalendarEvent(input)
    if (invalid) { setError(invalid); return }
    setSaving(true)
    setError('')
    try {
      await simpanAgenda(supabase, event?.id ?? null, input)
      onSaved(input.eventDate.slice(0, 7))
    } catch (failure) {
      setError(pesanGalat(failure))
      setSaving(false)
    }
  }

  return <form className="settings-form" aria-labelledby="calendar-form-title" noValidate onSubmit={submit}>
    <h2 id="calendar-form-title">{event ? 'Ubah agenda' : 'Tambah agenda'}</h2>
    <fieldset disabled={saving}>
      <label htmlFor="calendar-title">Nama agenda</label>
      <input ref={titleRef} id="calendar-title" maxLength={160} value={input.title} onChange={change => update('title', change.target.value)} />
      <label htmlFor="calendar-kind">Jenis agenda</label>
      <select id="calendar-kind" value={input.kind} onChange={change => update('kind', change.target.value)}>
        {Object.entries(calendarKindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <div className="settings-form-pair">
        <div><label htmlFor="calendar-start">Tanggal mulai</label>
          <input id="calendar-start" type="date" value={input.eventDate} onChange={change => update('eventDate', change.target.value)} /></div>
        <div><label htmlFor="calendar-end">Tanggal selesai</label>
          <input id="calendar-end" type="date" min={input.eventDate} value={input.endDate} aria-describedby="calendar-end-help" onChange={change => update('endDate', change.target.value)} />
          <small id="calendar-end-help">Kosongkan bila hanya satu hari.</small></div>
      </div>
      <label htmlFor="calendar-description">Keterangan (opsional)</label>
      <textarea id="calendar-description" rows={3} maxLength={2000} value={input.description} onChange={change => update('description', change.target.value)} />
    </fieldset>
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="actions">
      <button className="button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan agenda'}</button>
      <button className="button secondary" type="button" disabled={saving} onClick={onCancel}>Batal</button>
    </div>
  </form>
}
