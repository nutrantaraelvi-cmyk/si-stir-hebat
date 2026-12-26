// Menjalankan public/sw.js yang asli di Node. Server HTTP lokal meniru Cloudflare
// Workers dengan html_handling bawaan: /index.html dialihkan (307) ke /.
// https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { parseHeadersFile } from '../scripts/lib/headers-file.ts'

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
const cangkang = kode => `<!doctype html><title>Data Contoh</title><script type="module" src="/assets/index-${kode}.js"></script>`
const html = cangkang('abc123')
const shellCsp = "default-src 'self'"
let server
let origin
// Isi yang tayang di hosting; tes rilis baru menggantinya sementara.
let tayang = html
let daftarHalaman = ['/assets/Jurnal-1.js', '/assets/Jurnal-1.css']

before(async () => {
  server = createServer((request, response) => {
    if (request.url === '/index.html') response.writeHead(307, { Location: '/' }).end()
    else if (request.url === '/') response.writeHead(200, { 'Content-Type': 'text/html', 'Content-Security-Policy': shellCsp }).end(tayang)
    else if (request.url === '/aset.json') response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(daftarHalaman))
    else if (request.url.startsWith('/assets/')) response.writeHead(200, { 'Content-Type': 'text/javascript' }).end('export {}')
    else response.writeHead(404).end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${server.address().port}`
})
after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections() }))

const absolute = input => typeof input === 'string' ? new URL(input, origin).href : input.url

function createCaches() {
  const stores = new Map()
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map())
    const store = stores.get(name)
    return {
      match: async request => store.get(absolute(request))?.clone(),
      put: async (request, response) => { store.set(absolute(request), response) },
      keys: async () => [...store.keys()].map(url => ({ url })),
      delete: async request => store.delete(absolute(request)),
    }
  }
  return {
    open,
    keys: async () => [...stores.keys()],
    delete: async name => stores.delete(name),
    match: async request => {
      for (const store of stores.values()) {
        const hit = store.get(absolute(request))
        if (hit) return hit.clone()
      }
      return undefined
    },
  }
}

function startWorker({ caches = createCaches(), network = input => fetch(absolute(input)) } = {}) {
  const listeners = new Map()
  class WorkerRequest extends Request {
    constructor(input, init) { super(absolute(input), init) }
  }
  vm.runInNewContext(source, {
    self: {
      addEventListener: (type, listener) => listeners.set(type, listener),
      skipWaiting: async () => undefined,
      clients: { claim: async () => undefined },
      location: new URL(origin),
    },
    caches,
    fetch: async input => network(typeof input === 'string' ? absolute(input) : input),
    Request: WorkerRequest,
    Response,
    URL,
  })
  async function dispatch(type, event = {}) {
    const background = []
    let answer
    listeners.get(type)({
      ...event,
      waitUntil: promise => { background.push(promise) },
      respondWith: promise => { answer = promise },
    })
    const response = await answer
    await Promise.all(background)
    return response
  }
  return {
    caches,
    install: async () => { await dispatch('install'); await dispatch('activate') },
    fetch: request => dispatch('fetch', { request }),
    /** Pesan dari halaman; menghasilkan jawaban yang diterima halaman. */
    message: async data => {
      const answers = []
      await dispatch('message', { data, ports: [{ postMessage: answer => answers.push(answer) }] })
      return answers
    },
  }
}

const navigation = path => ({ method: 'GET', mode: 'navigate', url: new URL(path, origin).href })

test('navigasi dijawab cangkang yang bukan hasil pengalihan', async () => {
  const worker = startWorker()
  await worker.install()
  const response = await worker.fetch(navigation('/dashboard'))
  assert.equal(response.status, 200)
  // Browser menolak respons "redirected" untuk navigasi: halaman gagal dibuka.
  assert.equal(response.redirected, false)
  assert.equal(response.headers.get('Content-Security-Policy'), shellCsp, 'header keamanan ikut tersimpan')
  assert.equal(await response.text(), html)
})

test('cangkang dan aset entri tetap tersedia saat koneksi putus', async () => {
  const online = startWorker()
  await online.install()
  const offline = startWorker({ caches: online.caches, network: async () => { throw new TypeError('Failed to fetch') } })
  const page = await offline.fetch(navigation('/absensi'))
  assert.equal(page.redirected, false)
  assert.equal(await page.text(), html)
  const asset = await offline.fetch({ method: 'GET', mode: 'cors', url: `${origin}/assets/index-abc123.js` })
  assert.equal(await asset.text(), 'export {}')
})

test('cangkang rusak dari versi lama dibuang saat service worker baru aktif', async () => {
  const caches = createCaches()
  const broken = await fetch(`${origin}/index.html`)
  assert.equal(broken.redirected, true, 'server tiruan memang mengalihkan /index.html')
  await (await caches.open('si-stir-shell-v2')).put('/index.html', broken)
  const worker = startWorker({ caches })
  await worker.install()
  assert.equal((await caches.keys()).includes('si-stir-shell-v2'), false)
  assert.equal((await worker.fetch(navigation('/'))).redirected, false)
})

test('respons hasil pengalihan tidak pernah disimpan sebagai cangkang', async () => {
  const worker = startWorker({ network: () => fetch(`${origin}/index.html`) })
  await worker.install()
  assert.equal(await worker.caches.match('/'), undefined)
  assert.equal(await worker.caches.match('/index.html'), undefined)
})

test('CSP connect-src mengizinkan setiap host luar yang diambil service worker', async () => {
  const headers = parseHeadersFile(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'))
  const csp = headers.find(rule => rule.path === '/*').headers['Content-Security-Policy']
  const sources = name => csp.split(';').map(part => part.trim().split(/\s+/)).find(([directive]) => directive === name)?.slice(1) ?? []
  const pageHosts = [...sources('style-src'), ...sources('font-src')].filter(value => /^https:\/\/[^*]+$/.test(value))
  const fetched = []
  const worker = startWorker({ network: async input => { fetched.push(new URL(absolute(input)).origin); return new Response('ok') } })
  for (const host of pageHosts) await worker.fetch({ method: 'GET', mode: 'cors', url: `${host}/contoh` })
  assert.notEqual(fetched.length, 0, 'tes ini harus benar-benar memicu fetch')
  // fetch() di service worker diperiksa dengan connect-src, bukan style-src/font-src.
  for (const host of fetched) assert.ok(sources('connect-src').includes(host), `${host} belum ada di connect-src`)
})

test('permintaan segarkan memasang rilis baru sebelum halaman dimuat ulang', async t => {
  const worker = startWorker()
  await worker.install()
  t.after(() => { tayang = html })
  tayang = cangkang('rilis2')
  assert.deepEqual(await worker.message('segarkan-cangkang'), ['selesai'])
  // Muat ulang dijawab dari cache, jadi harus sudah berisi rilis baru beserta aset entrinya.
  const offline = startWorker({ caches: worker.caches, network: async () => { throw new TypeError('Failed to fetch') } })
  assert.equal(await (await offline.fetch(navigation('/dashboard'))).text(), tayang)
  assert.ok(await worker.caches.match('/assets/index-rilis2.js'))
})

test('halaman tetap mendapat jawaban bila penyegaran gagal, dan cangkang lama tidak hilang', async () => {
  const online = startWorker()
  await online.install()
  const offline = startWorker({ caches: online.caches, network: async () => { throw new TypeError('Failed to fetch') } })
  assert.deepEqual(await offline.message('segarkan-cangkang'), ['gagal'], 'halaman tidak dimuat ulang ke rilis lama')
  assert.equal(await (await offline.fetch(navigation('/'))).text(), html)
})

test('halaman yang belum pernah dibuka tersedia saat koneksi putus', async () => {
  const online = startWorker()
  await online.install()
  await online.message('simpan-halaman')
  const offline = startWorker({ caches: online.caches, network: async () => { throw new TypeError('Failed to fetch') } })
  for (const path of daftarHalaman) assert.equal((await offline.fetch({ method: 'GET', mode: 'cors', url: `${origin}${path}` })).status, 200, path)
})

test('pesan yang tidak dikenal diabaikan', async () => {
  const worker = startWorker()
  assert.deepEqual(await worker.message('hapus-semua'), [])
  assert.deepEqual(await worker.message({ jenis: 'lain' }), [])
})

test('pembersihan membuang aset rilis lama, bukan aset yang masih dipakai', async () => {
  const worker = startWorker()
  // Aset entri dan daftar halaman tersimpan paling awal, jadi paling dulu kena bila hanya umur yang dilihat.
  await worker.install()
  await worker.message('simpan-halaman')
  const assets = await worker.caches.open('si-stir-assets-v2')
  for (let i = 0; i < 200; i += 1) await assets.put(`/assets/lama-${i}.js`, new Response('export {}'))
  await worker.fetch({ method: 'GET', mode: 'cors', url: `${origin}/assets/baru.js` })
  assert.equal((await assets.keys()).length, 150)
  for (const path of ['/assets/index-abc123.js', ...daftarHalaman, '/assets/baru.js']) assert.ok(await assets.match(path), path)
  assert.equal(await assets.match('/assets/lama-0.js'), undefined)
})

test('rilis yang terunduh sebagian tidak menggantikan rilis lama yang masih utuh', async t => {
  const awal = startWorker()
  await awal.install()
  t.after(() => { tayang = html })
  tayang = cangkang('rilis3')
  const goyah = startWorker({ caches: awal.caches, network: async input => {
    if (absolute(input).includes('rilis3')) throw new TypeError('Failed to fetch')
    return fetch(input)
  } })
  assert.deepEqual(await goyah.message('segarkan-cangkang'), ['gagal'])
  const offline = startWorker({ caches: awal.caches, network: async () => { throw new TypeError('Failed to fetch') } })
  assert.equal(await (await offline.fetch(navigation('/dashboard'))).text(), html)
})

test('halaman tetap terbuka saat penyimpanan perangkat penuh', async () => {
  const caches = createCaches()
  const penuh = { ...caches, open: async nama => ({ ...await caches.open(nama), put: async () => { throw new DOMException('Penuh', 'QuotaExceededError') } }) }
  const response = await startWorker({ caches: penuh }).fetch(navigation('/dashboard'))
  assert.equal(await response.text(), html)
})
