import { useEffect, useState } from 'react'
import { fetchOwnRole } from '../../lib/api/own-role'
import { supabase } from '../../lib/supabase'
import type { SchoolRole } from '../../utils/permissions'
import { useAuth } from './auth-context'

export type OwnRoleState =
  | { state: 'loading' }
  | { state: 'error' }
  | { state: 'ready'; role: SchoolRole }

/** Peran akun sendiri; naikkan `attempt` untuk membacanya ulang dari server. */
export function useOwnRole(attempt = 0): OwnRoleState {
  const { session } = useAuth()
  const userId = session?.user.id
  const [result, setResult] = useState<{ key: string; value: OwnRoleState } | null>(null)
  const key = `${userId ?? ''}:${attempt}`

  useEffect(() => {
    const client = supabase
    if (!client || !userId) return
    const controller = new AbortController()
    fetchOwnRole(client, userId, { signal: controller.signal, segarkan: attempt > 0 })
      .then(role => setResult({ key, value: { state: 'ready', role } }))
      .catch(() => { if (!controller.signal.aborted) setResult({ key, value: { state: 'error' } }) })
    return () => controller.abort()
  }, [key, userId, attempt])

  if (!supabase || !userId) return { state: 'ready', role: 'pending' }
  return result?.key === key ? result.value : { state: 'loading' }
}
