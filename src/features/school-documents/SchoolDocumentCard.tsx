import type { SchoolDocument, SchoolDocumentCategory, SchoolDocumentReview, SchoolDocumentVersion } from './api'
import { acceptedFiles, categoryLabel, formatDate, formatSize, statusLabels } from './document-format'

export type DocumentAction = 'submitted' | 'approved' | 'needs_revision' | 'archived'
export type HistoryState = { versions: SchoolDocumentVersion[]; reviews: SchoolDocumentReview[] }

type Props = {
  item: SchoolDocument
  categories: SchoolDocumentCategory[]
  isOwner: boolean
  reviewer: boolean
  busy: string
  note: string
  history?: HistoryState
  historyLoading: string
  onNote: (value: string) => void
  onVersionFile: (file: File | null) => void
  onUploadVersion: () => void
  onAdvance: (status: DocumentAction) => void
  onArchive: () => void
  onToggleHistory: () => void
  onDownload: (filePath: string) => void
}

export function SchoolDocumentCard({ item, categories, isOwner, reviewer, busy, note, history, historyLoading, onNote, onVersionFile, onUploadVersion, onAdvance, onArchive, onToggleHistory, onDownload }: Props) {
  const busyRow = busy.endsWith(item.id)
  return <article className="announcement">
            <div className="announcement-meta">
              <span className="badge">{categoryLabel(categories, item.category)}</span>
              <span className="badge">{statusLabels[item.status]}</span>
              <span>{formatSize(item.file_size)}</span>
              <time dateTime={item.updated_at}>{formatDate(item.updated_at)}</time>
            </div>
            <h3>{item.title}</h3>
            {item.description && <p className="announcement-body">{item.description}</p>}
            {item.review_note && <p className="help">Catatan pemeriksa: {item.review_note}</p>}
            <button className="text-button" type="button" disabled={Boolean(busy)} onClick={() => onDownload(item.file_path)}>
              {busy === `download:${item.id}` ? 'Mengunduh…' : 'Unduh berkas dokumen'}
            </button>
            {isOwner && (item.status === 'draft' || item.status === 'needs_revision') && <div className="announcement-editor">
              <label htmlFor={`version-file-${item.id}`}>Ganti berkas dengan versi baru</label>
              <input id={`version-file-${item.id}`} type="file" accept={acceptedFiles} disabled={Boolean(busy)} onChange={event => onVersionFile(event.target.files?.[0] ?? null)} />
              <div className="button-row">
                <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => onUploadVersion()}>
                  {busy === `version:${item.id}` ? 'Mengunggah…' : 'Unggah versi baru'}
                </button>
                <button className="button" type="button" disabled={Boolean(busy)} onClick={() => onAdvance('submitted')}>
                  {busy === `submitted:${item.id}` ? 'Mengajukan…' : 'Ajukan persetujuan'}
                </button>
              </div>
            </div>}
            {reviewer && item.status === 'submitted' && <div className="announcement-editor">
              <label htmlFor={`note-${item.id}`}>Catatan pemeriksa untuk {item.title}</label>
              <textarea id={`note-${item.id}`} rows={3} maxLength={2000} value={note} onChange={event => onNote(event.target.value)} disabled={Boolean(busy)} placeholder="Wajib untuk pengembalian revisi (minimal 5 karakter)." />
              <div className="button-row">
                <button className="button" type="button" disabled={Boolean(busy)} onClick={() => onAdvance('approved')}>
                  {busy === `approved:${item.id}` ? 'Menyetujui…' : 'Setujui dokumen'}
                </button>
                <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => onAdvance('needs_revision')}>
                  {busy === `needs_revision:${item.id}` ? 'Mengembalikan…' : 'Kembalikan dengan catatan'}
                </button>
              </div>
            </div>}
            {reviewer && item.status === 'approved' && <div className="button-row">
              <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => onArchive()}>
                Arsipkan dokumen
              </button>
            </div>}
            <button className="text-button" type="button" disabled={Boolean(historyLoading) || busyRow} onClick={() => onToggleHistory()}>
              {historyLoading === item.id ? 'Memuat riwayat…' : history ? 'Sembunyikan riwayat' : 'Lihat riwayat versi & tinjauan'}
            </button>
            {history && <div className="help">
              <p>Versi berkas:</p>
              {history.versions.length === 0 ? <p>Belum ada catatan versi.</p> : <ul>
                {history.versions.map(version => <li key={version.id}>
                  Versi {version.version_number} ({formatSize(version.file_size)}, {formatDate(version.created_at)}){' '}
                  <button className="text-button" type="button" disabled={Boolean(busy)} onClick={() => onDownload(version.file_path)}>
                    Unduh versi {version.version_number}
                  </button>
                </li>)}
              </ul>}
              <p>Tinjauan: {history.reviews.length === 0 ? 'belum ada keputusan pemeriksaan.' : history.reviews.map(review => `${statusLabels[review.from_status]} → ${statusLabels[review.to_status]} (${formatDate(review.created_at)})${review.note ? `: ${review.note}` : ''}`).join('; ')}</p>
            </div>}
  </article>
}
