import { useEffect, useState } from 'react'
import { EmptyState, ErrorNotice, LoadingState } from '../../components/ui/Feedback'
import { TruncationNotice } from '../../components/ui/TruncationNotice'
import { supabase } from '../../lib/supabase'
import { SCHOOL_TIME_LABEL, formatSchoolDateTime } from '../../utils/date'
import { clientErrorSourceLabels, daftarGalatAplikasi, type ClientErrorEntry } from './client-errors-api'

type ListState =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; items: ClientErrorEntry[]; hasMore: boolean }

const formatTime = (value: string) => formatSchoolDateTime(value, { dateStyle: 'medium', timeStyle: 'short' })

// Galat dari browser pengguna, terbaca 30 hari. Teks sudah disamarkan sebelum dikirim.
export function ClientErrorList() {
  const [attempt, setAttempt] = useState(0)
  const [listState, setListState] = useState<ListState>({ state: 'loading' })

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    daftarGalatAplikasi(client)
      .then(result => { if (active) setListState({ state: 'ready', ...result }) })
      .catch(() => { if (active) setListState({ state: 'error' }) })
    return () => { active = false }
  }, [attempt])

  const reload = () => { setListState({ state: 'loading' }); setAttempt(value => value + 1) }

  return <section className="client-errors" aria-labelledby="client-errors-title">
    <div className="client-errors-heading">
      <div><h2 id="client-errors-title">Galat aplikasi</h2><p>Galat yang dialami pengguna di browser selama 30 hari terakhir. Email, token, dan deret angka panjang sudah disamarkan.</p></div>
      <button className="text-button" type="button" onClick={reload}>Muat ulang</button>
    </div>
    {listState.state === 'loading' && <LoadingState />}
    {listState.state === 'error' && <ErrorNotice onRetry={reload}>Galat aplikasi belum dapat dimuat. Pastikan migration terbaru sudah diterapkan.</ErrorNotice>}
    {listState.state === 'ready' && (listState.items.length === 0
      ? <EmptyState>Belum ada galat yang dilaporkan.</EmptyState>
      : <table className="data-table">
        <thead><tr><th scope="col">Waktu ({SCHOOL_TIME_LABEL})</th><th scope="col">Asal</th><th scope="col">Halaman</th><th scope="col">Pesan</th></tr></thead>
        <tbody>{listState.items.map(item => <tr key={item.id}>
          <td data-label="Waktu"><time dateTime={item.created_at}>{formatTime(item.created_at)}</time></td>
          <td data-label="Asal">{clientErrorSourceLabels[item.source] ?? item.source}</td>
          <td data-label="Halaman"><code>{item.path || '—'}</code></td>
          <td data-label="Pesan">{item.message}</td>
        </tr>)}</tbody>
      </table>)}
    {listState.state === 'ready' && <TruncationNotice hasMore={listState.hasMore} />}
  </section>
}
