// Percakapan halaman dengan public/sw.js. Tanpa service worker (server dev, HTTP biasa,
// mode samaran) semua fungsi di sini tetap aman dipanggil.
const ANSWER_LIMIT_MS = 5_000

type SlowConnection = { saveData?: boolean; effectiveType?: string }

const controller = () => navigator.serviceWorker?.controller ?? null

/**
 * Memuat ulang halaman memakai rilis terbaru. `location.reload()` saja tidak cukup:
 * service worker menjawabnya dengan cangkang tersimpan, yang bisa masih rilis lama.
 */
export async function reloadToLatest(): Promise<void> {
  const worker = controller()
  if (worker) await new Promise<void>(resolve => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => resolve()
    setTimeout(resolve, ANSWER_LIMIT_MS)
    worker.postMessage('segarkan-cangkang', [port2])
  })
  window.location.reload()
}

/** Menyimpan semua halaman untuk dipakai saat offline. Dilewati saat pengguna menghemat data atau jaringannya 2G. */
export function savePagesForOffline(): void {
  const { connection } = navigator as Navigator & { connection?: SlowConnection }
  if (connection?.saveData || connection?.effectiveType?.includes('2g')) return
  controller()?.postMessage('simpan-halaman')
}
