import { useState, type FormEvent } from 'react'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { supabase } from '../../lib/supabase'
import { daftarMasaSimpan, simpanMasaSimpan } from './settings-api'
import { parseRetentionYears, retentionActionLabels, retentionCategoryLabels, retentionUnitLabels, type RetentionAction, type RetentionPolicy, type RetentionUnit } from './settings-model'
import { pesanGalat, useLoaded } from './use-loaded'

export function RetentionPanel({ canManage }: { canManage: boolean }) {
  const { value, reload } = useLoaded(daftarMasaSimpan)
  const [editing, setEditing] = useState<RetentionPolicy | null>(null)
  const [message, setMessage] = useState('')

  return <>
    <p>Kebijakan tertulis tentang berapa lama data disimpan. Tidak ada data yang terhapus otomatis: penghapusan tetap melalui permintaan yang disetujui kepala sekolah.</p>
    {message && <p className="settings-success" role="status">{message}</p>}
    {value.state === 'loading' && <LoadingState />}
    {value.state === 'error' && <ErrorNotice onRetry={reload}>Masa simpan data belum dapat dimuat.</ErrorNotice>}
    {value.state === 'ready' && value.data.length === 0 && <EmptyState>Belum ada kebijakan masa simpan.</EmptyState>}
    {value.state === 'ready' && value.data.length > 0 && <ul className="settings-list" aria-label="Masa simpan data">
      {value.data.map(policy => <li key={policy.category}>
        <div className="settings-item-copy"><h3>{retentionCategoryLabels[policy.category] ?? policy.category}</h3>
          <p>{policy.retention_years} {retentionUnitLabels[policy.retention_unit]}, lalu {retentionActionLabels[policy.action].toLowerCase()}</p></div>
        {canManage && editing?.category !== policy.category && <div className="settings-item-actions"><button className="text-button" type="button" disabled={editing !== null}
          onClick={() => { setEditing(policy); setMessage('') }}>Ubah<span className="sr-only"> masa simpan {retentionCategoryLabels[policy.category]}</span></button></div>}
        {canManage && editing?.category === policy.category && <RetentionForm policy={policy} onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); setMessage(`Masa simpan ${retentionCategoryLabels[policy.category]} tersimpan.`); reload() }} />}
      </li>)}
    </ul>}
  </>
}

function RetentionForm({ policy, onSaved, onCancel }: { policy: RetentionPolicy; onSaved: () => void; onCancel: () => void }) {
  const [years, setYears] = useState(String(policy.retention_years))
  const [unit, setUnit] = useState<RetentionUnit>(policy.retention_unit)
  const [action, setAction] = useState<RetentionAction>(policy.action)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !supabase) return
    const parsed = parseRetentionYears(years)
    if (parsed === null) { setError('Isi lama simpan 0 sampai 100, tanpa koma.'); return }
    setSaving(true)
    setError('')
    try {
      await simpanMasaSimpan(supabase, policy.category, { years: parsed, unit, action })
      onSaved()
    } catch (failure) {
      setError(pesanGalat(failure))
      setSaving(false)
    }
  }

  return <form className="settings-form settings-form--inline" aria-label={`Ubah masa simpan ${retentionCategoryLabels[policy.category]}`} noValidate onSubmit={submit}>
    <fieldset disabled={saving}>
      <label htmlFor="retention-years">Lama simpan</label>
      <input id="retention-years" inputMode="numeric" autoComplete="off" value={years} onChange={event => setYears(event.target.value)} />
      <label htmlFor="retention-unit">Satuan</label>
      <select id="retention-unit" value={unit} onChange={event => setUnit(event.target.value as RetentionUnit)}>
        {Object.entries(retentionUnitLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
      <label htmlFor="retention-action">Setelah masa simpan</label>
      <select id="retention-action" value={action} onChange={event => setAction(event.target.value as RetentionAction)}>
        {Object.entries(retentionActionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </fieldset>
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="actions">
      <button className="button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
      <button className="button secondary" type="button" disabled={saving} onClick={onCancel}>Batal</button>
    </div>
  </form>
}
