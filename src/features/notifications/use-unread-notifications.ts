import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { hitungNotifikasiBelumDibaca, notificationsChangedEvent } from './api'

export type UnreadState = { state: 'loading' } | { state: 'ready'; count: number } | { state: 'error' }

// Penghitung belum dibaca untuk satu akun. Komponen pemakai di-key dengan
// userId, dan setiap respons dicocokkan dengan nomor permintaan terakhir serta
// akun aktif, sehingga respons lambat dari akun sebelumnya tidak dipakai.
export function useUnreadNotifications(userId: string, enabled: boolean): UnreadState {
  const location = useLocation()
  const [state, setState] = useState<UnreadState>({ state: 'loading' })
  const sequence = useRef(0)
  const owner = useRef(userId)
  owner.current = userId

  const load = useCallback(() => {
    const client = supabase
    if (!client || !enabled) return
    const ticket = ++sequence.current
    const requestedFor = userId
    hitungNotifikasiBelumDibaca(client).then(
      count => { if (ticket === sequence.current && owner.current === requestedFor) setState({ state: 'ready', count }) },
      () => { if (ticket === sequence.current && owner.current === requestedFor) setState({ state: 'error' }) },
    )
  }, [enabled, userId])

  useEffect(() => { load() }, [load, location.pathname])

  useEffect(() => {
    if (!enabled) return
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    window.addEventListener(notificationsChangedEvent, load)
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      sequence.current += 1 // batalkan respons yang masih di jalan
      window.removeEventListener(notificationsChangedEvent, load)
      window.removeEventListener('focus', load)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, load])

  return state
}

export function unreadLabel(state: UnreadState) {
  if (state.state === 'error') return 'Notifikasi, jumlah belum dibaca gagal dimuat'
  if (state.state === 'loading') return 'Notifikasi'
  return state.count ? `Notifikasi, ${state.count} belum dibaca` : 'Notifikasi, tidak ada yang belum dibaca'
}

export function unreadBadge(state: UnreadState) {
  if (state.state === 'error') return '!'
  if (state.state === 'ready' && state.count > 0) return state.count > 99 ? '99+' : String(state.count)
  return ''
}
