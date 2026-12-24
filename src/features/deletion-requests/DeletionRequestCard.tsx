import type { ReactNode } from 'react'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { deletionStatusLabels, deletionStatusTones, deletionSubjectLabels, type DeletionFilter, type DeletionRequest } from './api'

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' })
const formatDate = (value: string) => dateFormat.format(new Date(value))

export function DeletionRequestCard({ item, children }: { item: DeletionRequest; children?: ReactNode }) {
  return <li className="deletion-card">
    <div className="deletion-card-head">
      <h2>{deletionSubjectLabels[item.subject_type]}</h2>
      <StatusBadge tone={deletionStatusTones[item.status]}>{deletionStatusLabels[item.status]}</StatusBadge>
    </div>
    <dl className="deletion-values">
      <div><dt>Pemohon</dt><dd>{item.requester_name}</dd></div>
      <div className="deletion-wide"><dt>Data yang diminta dihapus</dt><dd>{item.subject_description}</dd></div>
      <div className="deletion-wide"><dt>Alasan</dt><dd>{item.reason}</dd></div>
    </dl>
    <p className="deletion-time">Dicatat <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
      {item.decided_at && <> · diputuskan <time dateTime={item.decided_at}>{formatDate(item.decided_at)}</time></>}
      {item.executed_at && <> · dilaksanakan <time dateTime={item.executed_at}>{formatDate(item.executed_at)}</time></>}</p>
    {item.decision_note && <p className="deletion-note"><strong>Catatan kepala sekolah:</strong> {item.decision_note}</p>}
    {item.execution_note && <p className="deletion-note"><strong>Catatan pelaksanaan:</strong> {item.execution_note}</p>}
    {children}
  </li>
}

export function DeletionFilterButtons({ filter, openLabel, onChange }: { filter: DeletionFilter; openLabel: string; onChange: (filter: DeletionFilter) => void }) {
  return <div className="deletion-filter" role="group" aria-label="Saring permintaan">
    <button type="button" className={filter === 'open' ? 'button' : 'button secondary'} aria-pressed={filter === 'open'} onClick={() => onChange('open')}>{openLabel}</button>
    <button type="button" className={filter === 'all' ? 'button' : 'button secondary'} aria-pressed={filter === 'all'} onClick={() => onChange('all')}>Semua riwayat</button>
  </div>
}
