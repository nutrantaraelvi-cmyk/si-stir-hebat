import { useSyncExternalStore } from 'react'

// Preferensi tampilan yang disimpan di perangkat. Bukan tempat data sekolah.
const CHANGED = 'si-stir:preferensi'

export function readPreference(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}

export function writePreference(key: string, value: string): void {
  try { window.localStorage.setItem(key, value) } catch { /* penyimpanan penuh atau diblokir: abaikan */ }
  window.dispatchEvent(new Event(CHANGED))
}

// `storage` hanya sampai ke tab lain; CHANGED memberi tahu tab ini.
function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGED, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** Nilai mentah sebuah preferensi. Komponen pemakainya ikut berubah begitu nilainya disimpan. */
export function usePreference(key: string | null): string | null {
  return useSyncExternalStore(subscribe, () => key === null ? null : readPreference(key), () => null)
}
