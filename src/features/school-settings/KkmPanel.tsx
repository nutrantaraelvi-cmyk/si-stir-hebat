import { useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { ambilKkm } from '../../lib/kkm'
import { supabase } from '../../lib/supabase'
import { simpanKkm } from './settings-api'
import { parseKkm } from './settings-model'
import { pesanGalat, useLoaded } from './use-loaded'

const display = (kkm: number) => String(kkm).replace('.', ',')

export function KkmPanel({ canManage }: { canManage: boolean }) {
  const { value, reload } = useLoaded(ambilKkm)
  // `null` berarti isian belum disentuh, sehingga mengikuti angka dari database.
  const [draft, setDraft] = useState<string | null>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  if (value.state === 'loading') return <LoadingState />
  if (value.state === 'error') return <ErrorNotice onRetry={reload}>KKM belum dapat dimuat.</ErrorNotice>
  const current = value.data

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    const kkm = parseKkm(draft ?? String(current))
    if (kkm === null) { setError('Isi angka 0 sampai 100, paling banyak dua angka di belakang koma.'); return }
    setError('')
    if (kkm === current) { setDraft(null); setMessage(`KKM sudah ${display(kkm)}.`); return }
    setPending(kkm)
  }

  async function save(kkm: number) {
    if (!supabase) return
    setBusy(true)
    try {
      await simpanKkm(supabase, kkm)
      setMessage(`KKM tersimpan: ${display(kkm)}.`)
      setDraft(null)
      reload()
    } catch (failure) { setError(pesanGalat(failure)) }
    finally { setBusy(false); setPending(null) }
  }

  return <>
    <p>Nilai yang mencapai batas ini diberi label Tuntas di hasil asesmen, rekap akademik, dan berkas ekspornya. KKM dihitung dari persentase nilai terhadap nilai maksimum.</p>
    <p className="kkm-value">KKM saat ini <strong>{display(current)}</strong></p>
    {message && <p className="settings-success" role="status">{message}</p>}
    {canManage && <form className="settings-form" noValidate onSubmit={submit}>
      <label htmlFor="kkm">KKM baru (0 sampai 100)</label>
      <input id="kkm" inputMode="decimal" autoComplete="off" value={draft ?? display(current)} disabled={busy} onChange={event => setDraft(event.target.value)} />
      {error && <ErrorNotice>{error}</ErrorNotice>}
      <div className="actions"><button className="button" type="submit" disabled={busy}>Simpan KKM</button></div>
    </form>}
    <ConfirmDialog open={pending !== null} title="Ubah KKM?" busy={busy} confirmLabel="Ya, ubah KKM"
      description={`KKM berubah dari ${display(current)} menjadi ${display(pending ?? current)}. Label Tuntas dan Belum tuntas pada semua nilai, termasuk nilai lama, langsung mengikuti batas baru.`}
      onConfirm={() => pending !== null && void save(pending)} onCancel={() => setPending(null)} />
  </>
}
