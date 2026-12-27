import { reloadToLatest } from './features/device/service-worker'

// Didaftarkan hanya pada build produksi; server dev Vite tidak memakai service worker.
const RELOAD_KEY = 'si-stir-chunk-reload'

export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  // Cangkang dari cache bisa merujuk chunk rilis lama yang sudah dihapus dari
  // hosting. Muat ulang sekali agar cangkang baru dipakai. Saat offline muat ulang
  // tidak menolong, jadi halaman galat yang tampil dan menu lain tetap bisa dibuka.
  window.addEventListener('vite:preloadError', event => {
    if (!navigator.onLine) return
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < 10_000) return
    event.preventDefault()
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
    // Batasnya pendek: muat ulang yang datang terlambat bisa menghapus isian di halaman lain.
    void reloadToLatest(5_000)
  })
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => { /* aplikasi tetap berjalan tanpa mode offline */ })
  })
}
