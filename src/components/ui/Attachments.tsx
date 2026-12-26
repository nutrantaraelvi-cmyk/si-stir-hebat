import { useEffect, useId, useState, type FormEvent } from 'react'
import { Paperclip } from 'lucide-react'
import { EmptyState, ErrorNotice, LoadingState } from './Feedback'
import { compressPhoto, PHOTO_UNREADABLE } from '../../lib/compress-photo'
import { supabase } from '../../lib/supabase'
import '../../styles/components/ui/Attachments.css'

export type AttachmentBucket = {
  id: 'class-material-files' | 'absence-report-files'
  mimeTypes: string[]
  maxBytes: number
  formats: string
}

export const materialFiles: AttachmentBucket = {
  id: 'class-material-files',
  mimeTypes: [
    'application/pdf', 'image/jpeg', 'image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  maxBytes: 10 * 1024 * 1024,
  formats: 'PDF, JPEG, PNG, DOCX, PPTX, XLSX, maksimal 10 MB',
}

export const absenceFiles: AttachmentBucket = {
  id: 'absence-report-files',
  mimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  maxBytes: 5 * 1024 * 1024,
  formats: 'PDF, JPEG, PNG, maksimal 5 MB',
}

const maxFiles = 10

/** Nama objek: <ownerId>/<uuid 36 karakter>-<nama aman>. */
export function attachmentDisplayName(name: string) {
  return name.slice(37)
}

export function safeAttachmentName(name: string) {
  return name.replace(/[^A-Za-z0-9_.-]/g, '_').replace(/\.{2,}/g, '_').slice(-100) || 'berkas'
}

/** Daftar lampiran yang baru dimuat setelah dibuka, agar daftar panjang tidak memicu banyak permintaan. */
export function Attachments({ bucket, ownerId, editable, label = 'Lampiran' }: {
  bucket: AttachmentBucket
  ownerId: string
  editable: boolean
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return <div className="attachments">
    <button type="button" className="button secondary attachments-toggle" aria-expanded={open} aria-controls={panelId}
      onClick={() => setOpen(value => !value)}>
      <Paperclip aria-hidden="true" size={16} /> {open ? `Tutup ${label.toLowerCase()}` : label}
    </button>
    {open && <div id={panelId}><AttachmentPanel bucket={bucket} ownerId={ownerId} editable={editable} label={label} /></div>}
  </div>
}

function AttachmentPanel({ bucket, ownerId, editable, label }: { bucket: AttachmentBucket; ownerId: string; editable: boolean; label: string }) {
  const inputId = useId()
  const [files, setFiles] = useState<string[]>([])
  const [attempt, setAttempt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleteName, setDeleteName] = useState<string | null>(null)

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    setLoading(true)
    setListError(false)
    void (async () => {
      try {
        const { data, error: failure } = await client.storage.from(bucket.id).list(ownerId, {
          limit: maxFiles + 1, sortBy: { column: 'name', order: 'asc' },
        })
        if (failure) throw failure
        if (active) setFiles(data.map(item => item.name).filter(name => name.length > 37))
      } catch {
        if (active) setListError(true)
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [bucket.id, ownerId, attempt])

  async function run(task: () => Promise<void>, failureText: string) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await task()
    } catch {
      setError(failureText)
    } finally {
      setBusy(false)
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !editable || busy) return
    const form = event.currentTarget
    const picked = new FormData(form).get('attachment')
    const wrongFile = `Pilih berkas ${bucket.formats}.`
    if (!(picked instanceof File) || !bucket.mimeTypes.includes(picked.type) || picked.size === 0) {
      setError(wrongFile)
      return
    }
    if (files.length >= maxFiles) {
      setError(`Paling banyak ${maxFiles} lampiran. Hapus salah satu sebelum menambah.`)
      return
    }
    const client = supabase
    void run(async () => {
      const file = await compressPhoto(picked)
      if (!file) { setError(PHOTO_UNREADABLE); return }
      if (file.size > bucket.maxBytes) { setError(wrongFile); return }
      const { error: failure } = await client.storage.from(bucket.id)
        .upload(`${ownerId}/${crypto.randomUUID()}-${safeAttachmentName(file.name)}`, file, { contentType: file.type, upsert: false })
      if (failure) throw failure
      form.reset()
      setMessage('Lampiran berhasil diunggah.')
      setAttempt(value => value + 1)
    }, 'Unggahan ditolak. Lampiran hanya bisa ditambah selama data masih dapat diubah.')
  }

  function download(name: string) {
    const client = supabase
    if (!client || busy) return
    void run(async () => {
      const { data, error: failure } = await client.storage.from(bucket.id).download(`${ownerId}/${name}`, {}, { cache: 'no-store' })
      if (failure) throw failure
      const url = URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = attachmentDisplayName(name)
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'Lampiran gagal diunduh atau akses sudah berubah.')
  }

  function remove() {
    const client = supabase
    const target = deleteName
    if (!client || !editable || !target || busy) return
    void run(async () => {
      const { data, error: failure } = await client.storage.from(bucket.id).remove([`${ownerId}/${target}`])
      if (failure || !data.length) throw new Error('Deletion not confirmed')
      setDeleteName(null)
      setMessage('Lampiran dihapus.')
      setAttempt(value => value + 1)
    }, 'Penghapusan belum dikonfirmasi. Data mungkin sudah tidak dapat diubah.')
  }

  return <section className="attachments-panel" aria-label={label}>
    {message && <p role="status">{message}</p>}
    {error && <ErrorNotice>{error}</ErrorNotice>}
    {loading ? <LoadingState /> : listError
      ? <ErrorNotice onRetry={() => setAttempt(value => value + 1)}>Daftar lampiran gagal dimuat.</ErrorNotice>
      : files.length === 0 ? <EmptyState>Belum ada lampiran.</EmptyState>
      : <ul className="attachments-list">{files.slice(0, maxFiles).map(name => <li key={name}>
        <button type="button" className="text-button" disabled={busy} onClick={() => download(name)}>Unduh {attachmentDisplayName(name)}</button>
        {editable && <button type="button" className="text-button danger" disabled={busy} onClick={() => setDeleteName(name)}>Hapus {attachmentDisplayName(name)}</button>}
      </li>)}</ul>}
    {editable && deleteName && <div className="confirm-panel" role="alertdialog" aria-labelledby={`${inputId}-delete`}>
      <h4 id={`${inputId}-delete`}>Hapus {attachmentDisplayName(deleteName)}?</h4>
      <button type="button" className="button" disabled={busy} onClick={remove}>Ya, hapus</button>
      <button type="button" className="button secondary" disabled={busy} onClick={() => setDeleteName(null)}>Batal</button>
    </div>}
    {editable && <form className="attachments-form" onSubmit={upload}>
      <label htmlFor={inputId}>Tambah berkas ({bucket.formats})</label>
      <input id={inputId} type="file" name="attachment" accept={bucket.mimeTypes.join(',')} aria-describedby={`${inputId}-help`} disabled={busy} required />
      <small id={`${inputId}-help`}>Foto dari kamera dikecilkan otomatis sebelum dikirim.</small>
      <button type="submit" className="button secondary" disabled={busy}>{busy ? 'Memproses…' : 'Unggah lampiran'}</button>
    </form>}
  </section>
}
