import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

export type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T }
type Loader<T> = (client: SupabaseClient, signal: AbortSignal) => Promise<T>

/**
 * Memuat data untuk satu layar. `load` harus stabil (fungsi modul atau useCallback).
 * `reload` mempertahankan data lama sampai yang baru siap; `load` yang berganti tidak
 * pernah menampilkan data milik `load` sebelumnya.
 */
export function useLoaded<T>(load: Loader<T>): { value: Loaded<T>; reload: () => void } {
  const [result, setResult] = useState<{ load: Loader<T>; value: Loaded<T> } | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const client = supabase
    if (!client) { setResult({ load, value: { state: 'error' } }); return }
    const controller = new AbortController()
    load(client, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ load, value: { state: 'ready', data } }) })
      .catch(() => { if (!controller.signal.aborted) setResult({ load, value: { state: 'error' } }) })
    return () => controller.abort()
  }, [load, attempt])

  return {
    value: result?.load === load ? result.value : { state: 'loading' },
    reload: () => {
      setResult(current => current?.value.state === 'error' ? null : current)
      setAttempt(value => value + 1)
    },
  }
}

export const pesanGalat = (error: unknown) => error instanceof Error ? error.message : 'Permintaan belum berhasil. Silakan coba lagi.'
