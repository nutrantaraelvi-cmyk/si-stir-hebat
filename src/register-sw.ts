// Didaftarkan hanya pada build produksi; server dev Vite tidak memakai service worker.
const RELOAD_KEY = 'si-stir-chunk-reload'

export function registerServiceWorker() {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  // Cangkang dari cache bisa merujuk chunk rilis lama yang sudah dihapus dari
  // hosting. Muat ulang sekali agar cangkang baru (sudah diperbarui SW) dipakai.
  window.addEventListener('vite:preloadError', event => {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < 10_000) return
    event.preventDefault()
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
    window.location.reload()
  })
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => { /* aplikasi tetap berjalan tanpa mode offline */ })
  })
}
