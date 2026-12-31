import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { daftarPermintaanPenghapusan, type DeletionFilter, type DeletionRequest, type DeletionStatus } from './api'

export type DeletionListState =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; items: DeletionRequest[]; hasMore: boolean }

/** Memuat antrean permintaan; `reload` memuat ulang setelah tindakan berhasil. */
export function useDeletionList(filter: DeletionFilter, openStatuses: DeletionStatus[]) {
  const [list, setList] = useState<DeletionListState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const statusKey = openStatuses.join(',')

  useEffect(() => {
    const client = supabase
    if (!client) { setList({ state: 'error' }); return }
    const controller = new AbortController()
    setList({ state: 'loading' })
    daftarPermintaanPenghapusan(client, { filter, openStatuses: statusKey.split(',') as DeletionStatus[] }, controller.signal)
      .then(result => { if (!controller.signal.aborted) setList({ state: 'ready', ...result }) })
      .catch(() => { if (!controller.signal.aborted) setList({ state: 'error' }) })
    return () => controller.abort()
  }, [filter, statusKey, attempt])

  return { list, reload: () => setAttempt(value => value + 1) }
}
