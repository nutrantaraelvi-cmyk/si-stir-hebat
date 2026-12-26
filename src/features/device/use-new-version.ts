import { useEffect, useRef, useState } from 'react'
import { VERSION_META, findNewVersion } from './version-check'

const FIRST_CHECK_MS = 10_000
const GAP_MS = 60 * 60_000
const RETRY_MS = 5 * 60_000

/** Memberi tahu bila rilis lain sudah tayang. Tidak aktif di server dev karena penanda versinya tidak ada. */
export function useNewVersion() {
  const [available, setAvailable] = useState(false)
  const nextCheck = useRef(0)

  useEffect(() => {
    const current = document.querySelector<HTMLMetaElement>(`meta[name="${VERSION_META}"]`)?.content ?? null
    if (!current || available) return
    let active = true
    const check = async () => {
      if (document.hidden || Date.now() < nextCheck.current) return
      // Jeda acak: perangkat satu sekolah tidak memeriksa pada saat yang sama.
      nextCheck.current = Date.now() + GAP_MS * (1 + Math.random() / 4)
      const found = await findNewVersion(current)
      if (found === undefined) nextCheck.current = Date.now() + RETRY_MS
      if (found && active) setAvailable(true)
    }
    const first = window.setTimeout(check, FIRST_CHECK_MS)
    const timer = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      window.clearTimeout(first)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [available])

  // Setelah ditunda, tawaran muncul lagi pada pemeriksaan berikutnya (sekitar satu jam).
  return { available, postpone: () => setAvailable(false) }
}
