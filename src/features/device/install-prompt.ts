import { useSyncExternalStore } from 'react'

// Belum ada di tipe DOM: hanya Chromium (Android, Windows, ChromeOS, macOS, Linux) yang mengirimnya.
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> }
type InstallState = { readonly prompt: InstallPromptEvent | null; readonly installed: boolean }

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches
  || (navigator as Navigator & { standalone?: boolean }).standalone === true

let state: InstallState = { prompt: null, installed: isStandalone() }
const listeners = new Set<() => void>()

function update(next: Partial<InstallState>) {
  state = { ...state, ...next }
  listeners.forEach(listener => listener())
}

// Peristiwa ini datang sekali, sering sebelum halaman Akun dibuka, jadi ditangkap sejak modul dimuat.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  update({ prompt: event as InstallPromptEvent })
})
window.addEventListener('appinstalled', () => update({ prompt: null, installed: true }))

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, () => state)
}

/** Membuka dialog pasang milik browser. Peristiwanya hanya bisa dipakai sekali. */
export async function promptInstall(): Promise<void> {
  const { prompt } = state
  if (!prompt) return
  update({ prompt: null })
  try {
    await prompt.prompt()
  } catch { /* browser menolak membuka dialog: panduan manual sudah tampil sebagai gantinya */ }
}
