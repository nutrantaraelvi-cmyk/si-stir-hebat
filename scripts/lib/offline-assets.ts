// Berkas build yang disimpan service worker agar semua halaman terbuka saat offline.
// Pembuat PDF dan pembaca Excel (sekitar 540 KB) tetap diunduh saat dipakai.
export function isOfflineAsset(fileName: string): boolean {
  return /^assets\/.+\.(?:js|css|woff2)$/.test(fileName) && !/pdf|xlsx/i.test(fileName)
}
