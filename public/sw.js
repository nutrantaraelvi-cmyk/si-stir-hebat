// Service worker SI STIR HEBAT: hanya menyimpan cangkang aplikasi (index.html, aset
// build ber-hash, dan font publik Google) agar halaman terbuka seketika dan tetap
// tampil saat koneksi sekolah putus. Tidak pernah menyimpan respons Supabase atau
// data pribadi lain.
const SHELL_CACHE = 'si-stir-shell-v3'
const ASSET_CACHE = 'si-stir-assets-v2'
const FONT_CACHE = 'si-stir-fonts-v1'
const CACHES = [SHELL_CACHE, ASSET_CACHE, FONT_CACHE]
const MAX_ASSETS = 150
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com']
// Bukan '/index.html': Cloudflare mengalihkannya ke '/' (307), dan browser menolak
// respons hasil pengalihan sebagai jawaban navigasi, sehingga halaman gagal dibuka.
const SHELL_URL = '/'

// Simpan index.html sekaligus aset awal yang dirujuknya (JS/CSS entri), sehingga
// kunjungan berikutnya tidak perlu menunggu jaringan sama sekali.
async function cacheShell(response) {
  const html = await response.clone().text()
  const assets = [...new Set(html.match(/\/assets\/[^"'\s>]+/g) ?? [])]
  const assetCache = await caches.open(ASSET_CACHE)
  await Promise.all(assets.map(async path => {
    if (await assetCache.match(path)) return
    const asset = await fetch(path).catch(() => null)
    if (asset?.ok) await assetCache.put(path, asset)
  }))
  await (await caches.open(SHELL_CACHE)).put(SHELL_URL, response)
  await trimAssets()
}

async function refreshShell() {
  const response = await fetch(new Request(SHELL_URL, { cache: 'reload' }))
  if (response.ok && !response.redirected) await cacheShell(response.clone())
  return response
}

self.addEventListener('install', event => {
  event.waitUntil(refreshShell().catch(() => undefined).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('si-stir-') && !CACHES.includes(key)).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})

async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE)
  const keys = await cache.keys()
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map(key => cache.delete(key)))
}

function cacheFirst(event, cacheName, after) {
  const { request } = event
  event.respondWith(caches.match(request).then(cached => cached ?? fetch(request).then(response => {
    if (response.ok || response.type === 'opaque') {
      const copy = response.clone()
      event.waitUntil(caches.open(cacheName).then(cache => cache.put(request, copy)).then(after))
    }
    return response
  })))
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  if (FONT_HOSTS.includes(url.hostname)) {
    cacheFirst(event, FONT_CACHE)
    return
  }
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    // Tampilkan cangkang tersimpan seketika, lalu perbarui di latar belakang
    // (stale-while-revalidate). Rilis baru dipakai pada kunjungan berikutnya;
    // chunk lama yang hilang ditangani register-sw.ts dengan memuat ulang.
    const update = refreshShell()
    event.waitUntil(update.catch(() => undefined))
    event.respondWith(caches.match(SHELL_URL).then(cached => cached ?? update)
      .catch(async () => (await caches.match(SHELL_URL)) ?? Response.error()))
    return
  }

  if (url.pathname.startsWith('/assets/')) cacheFirst(event, ASSET_CACHE, trimAssets)
})
