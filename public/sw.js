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
// Daftar potongan JS/CSS semua halaman, dibuat vite.config.ts saat build.
const PAGES_URL = '/aset.json'

const assetsIn = text => [...new Set(text.match(/\/assets\/[^"'\s>]+/g) ?? [])]

async function storeAsset(cache, path) {
  if (await cache.match(path)) return
  const asset = await fetch(path).catch(() => null)
  // Penyimpanan perangkat bisa penuh; pemanggil yang memeriksa apakah aset benar-benar ada.
  if (asset?.ok) await cache.put(path, asset).catch(() => undefined)
}

// Simpan index.html sekaligus aset awal yang dirujuknya (JS/CSS entri), sehingga
// kunjungan berikutnya tidak perlu menunggu jaringan sama sekali. Rilis yang asetnya
// belum lengkap tidak disimpan: saat koneksi putus, cangkang lama yang utuh masih terbuka.
async function cacheShell(response) {
  const html = await response.clone().text()
  const assetCache = await caches.open(ASSET_CACHE)
  const paths = assetsIn(html)
  await Promise.all(paths.map(path => storeAsset(assetCache, path)))
  const stored = await Promise.all(paths.map(path => assetCache.match(path)))
  if (!stored.every(Boolean)) return false
  await (await caches.open(SHELL_CACHE)).put(SHELL_URL, response)
  await trimAssets().catch(() => undefined)
  return true
}

// Simpan semua halaman (sekitar 100 KB terkompresi) satu per satu, sehingga halaman
// yang belum pernah dibuka pun tampil saat koneksi putus dan terbuka seketika.
async function cachePages() {
  const response = await fetch(new Request(PAGES_URL, { cache: 'no-cache' }))
  if (!response.ok || response.redirected) return
  await (await caches.open(SHELL_CACHE)).put(PAGES_URL, response.clone())
  const assetCache = await caches.open(ASSET_CACHE)
  for (const path of assetsIn(await response.text())) await storeAsset(assetCache, path)
  await trimAssets()
}

async function refreshShell() {
  const response = await fetch(new Request(SHELL_URL, { cache: 'reload' }))
  const stored = response.ok && !response.redirected && await cacheShell(response.clone()).catch(() => false)
  return { response, stored }
}

self.addEventListener('install', event => {
  event.waitUntil(refreshShell().catch(() => undefined).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('si-stir-') && !CACHES.includes(key)).map(key => caches.delete(key))))
    .then(() => self.clients.claim()))
})

// Pekerjaan yang diminta halaman (src/features/device/service-worker.ts). Selalu dijawab
// 'selesai' atau 'gagal', agar halaman tidak menunggu.
const TASKS = new Map([
  ['segarkan-cangkang', async () => (await refreshShell()).stored],
  ['simpan-halaman', async () => { await cachePages(); return true }],
])

self.addEventListener('message', event => {
  const task = TASKS.get(event.data)
  if (task) event.waitUntil(task().catch(() => false).then(done => event.ports[0]?.postMessage(done ? 'selesai' : 'gagal')))
})

// Buang yang tertua lebih dulu, kecuali yang masih dirujuk cangkang atau daftar
// halaman: pustaka yang jarang berubah justru tersimpan paling awal.
async function trimAssets() {
  const [cache, shell] = await Promise.all([caches.open(ASSET_CACHE), caches.open(SHELL_CACHE)])
  const current = await Promise.all([SHELL_URL, PAGES_URL].map(async url => (await shell.match(url))?.text() ?? ''))
  const inUse = new Set(assetsIn(current.join(' ')))
  const keys = await cache.keys()
  const unused = keys.filter(key => !inUse.has(new URL(key.url).pathname))
  await Promise.all(unused.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map(key => cache.delete(key)))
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
    event.respondWith(caches.match(SHELL_URL).then(cached => cached ?? update.then(({ response }) => response))
      .catch(async () => (await caches.match(SHELL_URL)) ?? Response.error()))
    return
  }

  if (url.pathname.startsWith('/assets/')) cacheFirst(event, ASSET_CACHE, trimAssets)
})
