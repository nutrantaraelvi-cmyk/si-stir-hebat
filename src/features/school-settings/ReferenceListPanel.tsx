import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { supabase } from '../../lib/supabase'
import { daftarJenisDokumen, daftarStatusAbsensi, simpanJenisDokumen, simpanStatusAbsensi } from './settings-api'
import { documentTypeCategoryLabels, validateReference, type DocumentTypeCategory, type ReferenceInput, type ReferenceItem } from './settings-model'
import { pesanGalat, useLoaded } from './use-loaded'

type ReferenceSource = {
  /** Nama satu barisnya, dipakai pada tombol dan pesan. */
  singular: string
  description: string
  maxLength: number
  withCategory: boolean
  load: (client: SupabaseClient, signal: AbortSignal) => Promise<ReferenceItem[]>
  save: (client: SupabaseClient, id: string | null, input: ReferenceInput) => Promise<void>
}

export const statusSource: ReferenceSource = {
  singular: 'status absensi', maxLength: 80, withCategory: false, load: daftarStatusAbsensi, save: simpanStatusAbsensi,
  description: 'Daftar status kehadiran guru menurut kebijakan sekolah. Halaman Absensi guru saat ini hanya mencatat jam masuk dan pulang, jadi daftar ini belum dipakai di sana.',
}
export const documentTypeSource: ReferenceSource = {
  singular: 'jenis dokumen', maxLength: 120, withCategory: true, load: daftarJenisDokumen, save: simpanJenisDokumen,
  description: 'Daftar dokumen administrasi yang perlu disiapkan guru. Formulir unggah di Dokumen sekolah masih memakai kategorinya sendiri, jadi daftar ini belum tampil di sana.',
}

const emptyInput = (withCategory: boolean): ReferenceInput => ({ name: '', category: withCategory ? 'perencanaan' : '', isActive: true })

export function ReferenceListPanel({ source, canManage }: { source: ReferenceSource; canManage: boolean }) {
  const { value, reload } = useLoaded(source.load)
  const [editing, setEditing] = useState<ReferenceItem | 'new' | null>(null)
  const [message, setMessage] = useState('')

  return <>
    <p>{source.description}</p>
    {message && <p className="settings-success" role="status">{message}</p>}
    {canManage && !editing && value.state === 'ready' && <button className="button" type="button" onClick={() => { setEditing('new'); setMessage('') }}>Tambah {source.singular}</button>}
    {canManage && editing && <ReferenceForm key={editing === 'new' ? 'new' : editing.id} source={source} item={editing === 'new' ? null : editing}
      onSaved={name => { setEditing(null); setMessage(`"${name}" tersimpan.`); reload() }} onCancel={() => setEditing(null)} />}
    {value.state === 'loading' && <LoadingState />}
    {value.state === 'error' && <ErrorNotice onRetry={reload}>Daftar {source.singular} belum dapat dimuat.</ErrorNotice>}
    {value.state === 'ready' && value.data.length === 0 && <EmptyState>Belum ada {source.singular}.</EmptyState>}
    {value.state === 'ready' && value.data.length > 0 && <ul className="settings-list" aria-label={`Daftar ${source.singular}`}>
      {value.data.map(item => <li key={item.id}>
        <div className="settings-item-copy"><h3>{item.name}</h3>
          {source.withCategory && <p>{documentTypeCategoryLabels[item.category as DocumentTypeCategory] ?? item.category}</p>}</div>
        <StatusBadge tone={item.isActive ? 'success' : 'neutral'}>{item.isActive ? 'Aktif' : 'Nonaktif'}</StatusBadge>
        {canManage && <div className="settings-item-actions"><button className="text-button" type="button" disabled={editing !== null}
          onClick={() => { setEditing(item); setMessage('') }}>Ubah<span className="sr-only"> {item.name}</span></button></div>}
      </li>)}
    </ul>}
  </>
}

function ReferenceForm({ source, item, onSaved, onCancel }: { source: ReferenceSource; item: ReferenceItem | null; onSaved: (name: string) => void; onCancel: () => void }) {
  const [input, setInput] = useState<ReferenceInput>(() => item ? { name: item.name, category: item.category, isActive: item.isActive } : emptyInput(source.withCategory))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  useEffect(() => { nameRef.current?.focus() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !supabase) return
    const invalid = validateReference(input, source.maxLength, source.withCategory)
    if (invalid) { setError(invalid); return }
    setSaving(true)
    setError('')
    try {
      await source.save(supabase, item?.id ?? null, input)
      onSaved(input.name.trim())
    } catch (failure) {
      setError(pesanGalat(failure))
      setSaving(false)
    }
  }

  return <form className="settings-form" aria-labelledby="reference-form-title" noValidate onSubmit={submit}>
    <h3 id="reference-form-title">{item ? 'Ubah' : 'Tambah'} {source.singular}</h3>
    <fieldset disabled={saving}>
      <label htmlFor="reference-name">Nama</label>
      <input ref={nameRef} id="reference-name" maxLength={source.maxLength} value={input.name} onChange={event => setInput({ ...input, name: event.target.value })} />
      {source.withCategory && <><label htmlFor="reference-category">Kategori</label>
        <select id="reference-category" value={input.category} onChange={event => setInput({ ...input, category: event.target.value })}>
          {Object.entries(documentTypeCategoryLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></>}
      <label className="settings-check"><input type="checkbox" checked={input.isActive} onChange={event => setInput({ ...input, isActive: event.target.checked })} /> Aktif</label>
    </fieldset>
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <div className="actions">
      <button className="button" type="submit" disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan'}</button>
      <button className="button secondary" type="button" disabled={saving} onClick={onCancel}>Batal</button>
    </div>
  </form>
}
