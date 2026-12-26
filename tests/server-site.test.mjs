import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadSite } from '../scripts/server/site.mjs'

let induk, situs, situsAman
const minta = (jalur, opsi = {}) => situs({ method: 'GET', url: jalur, headers: {}, ...opsi })

before(async () => {
  induk = await mkdtemp(join(tmpdir(), 'si-stir-situs-'))
  const dist = join(induk, 'dist')
  await mkdir(join(dist, 'assets'), { recursive: true })
  await writeFile(join(induk, 'rahasia.txt'), 'DI LUAR DIST')
  await writeFile(join(dist, 'index.html'), '<!doctype html><div id="root"></div>')
  await writeFile(join(dist, 'manifest.webmanifest'), '{}')
  await writeFile(join(dist, 'sw.js'), 'self')
  await writeFile(join(dist, 'assets', 'app-abc.js'), 'export {}')
  await cp(new URL('../public/_headers', import.meta.url), join(dist, '_headers'))
  situs = await loadSite(dist)
  situsAman = await loadSite(dist, { https: true })
})
after(() => rm(induk, { recursive: true, force: true }))

test('halaman, manifest, dan aset dikirim dengan jenis serta aturan cache produksi', async () => {
  const beranda = await minta('/')
  assert.equal(beranda.status, 200)
  assert.equal(beranda.headers['content-type'], 'text/html; charset=utf-8')
  assert.equal(beranda.headers['cache-control'], 'public, max-age=0, must-revalidate')
  assert.match(String(beranda.body), /id="root"/)
  const aset = await minta('/assets/app-abc.js')
  assert.equal(aset.headers['content-type'], 'text/javascript; charset=utf-8')
  assert.equal(aset.headers['cache-control'], 'public, max-age=31536000, immutable')
  assert.equal((await minta('/sw.js')).headers['cache-control'], 'no-cache')
  assert.equal((await minta('/manifest.webmanifest')).headers['content-type'], 'application/manifest+json')
})

test('header keamanan sama dengan produksi; kewajiban HTTPS hanya dipasang pada HTTPS', async () => {
  const polos = (await minta('/')).headers
  assert.match(polos['content-security-policy'], /default-src 'self'/)
  assert.doesNotMatch(polos['content-security-policy'], /upgrade-insecure-requests/)
  assert.equal(polos['strict-transport-security'], undefined)
  assert.equal(polos['x-frame-options'], 'DENY')
  const aman = (await situsAman({ method: 'GET', url: '/', headers: {} })).headers
  assert.match(aman['content-security-policy'], /upgrade-insecure-requests/)
  assert.match(aman['strict-transport-security'], /max-age/)
})

test('rute aplikasi mendapat index.html, sedangkan aset yang hilang 404 tanpa cache', async () => {
  const rute = await minta('/dashboard/murid?x=1')
  assert.equal(rute.status, 200)
  assert.match(String(rute.body), /id="root"/)
  const hilang = await minta('/assets/rilis-lama.js')
  assert.equal(hilang.status, 404)
  assert.equal(hilang.headers['cache-control'], 'no-store')
  // Sama seperti Cloudflare: alamat kanonis beranda adalah `/`.
  const kanonis = await minta('/index.html')
  assert.deepEqual([kanonis.status, kanonis.headers.location], [307, '/'])
})

test('isi di luar folder build dan berkas pengaturan tidak pernah terkirim', async () => {
  for (const jalur of ['/../rahasia.txt', '/..%2frahasia.txt', '/%2e%2e/rahasia.txt', '/..%5crahasia.txt', '/assets/..%2f..%2frahasia.txt', '//rahasia.txt', '/_headers']) {
    const jawaban = await minta(jalur)
    assert.doesNotMatch(String(jawaban.body), /DI LUAR DIST|Content-Security-Policy/, jalur)
  }
  for (const rusak of ['/%E0%A4%A', '//[']) assert.equal((await minta(rusak)).status, 400, rusak)
})

test('hanya membaca: metode lain ditolak, HEAD tanpa isi, dan ETag menghemat kiriman', async () => {
  const kirim = await minta('/', { method: 'POST' })
  assert.deepEqual([kirim.status, kirim.headers.allow], [405, 'GET, HEAD'])
  const kepala = await minta('/assets/app-abc.js', { method: 'HEAD' })
  assert.deepEqual([kepala.status, kepala.body.length, kepala.headers['content-length']], [200, 0, 9])
  const { etag } = (await minta('/')).headers
  const sama = await minta('/', { headers: { 'if-none-match': `W/${etag}, "lain"` } })
  assert.deepEqual([sama.status, sama.body.length], [304, 0])
  assert.equal((await minta('/', { headers: { 'if-none-match': '"lama"' } })).status, 200)
})

test('folder yang belum di-build ditolak dengan petunjuk', async () => {
  await assert.rejects(loadSite(join(induk, 'belum-ada')), /npm run build/)
})

test('berkas titik tidak dilayani, dan folder yang bukan hasil build ditolak', async () => {
  const proyek = join(induk, 'proyek')
  await mkdir(join(proyek, 'assets', '.simpan'), { recursive: true })
  await writeFile(join(proyek, 'index.html'), '<!doctype html>')
  await writeFile(join(proyek, '.env.local'), 'RAHASIA=contoh')
  await assert.rejects(loadSite(proyek), /npm run build/)
  await writeFile(join(proyek, 'assets', 'app.js'), 'export {}')
  await writeFile(join(proyek, 'assets', '.simpan', 'a.js'), 'RAHASIA')
  const layani = await loadSite(proyek)
  for (const url of ['/.env.local', '/%2eenv.local', '/assets/.simpan/a.js']) {
    assert.doesNotMatch(String((await layani({ method: 'GET', url, headers: {} })).body), /RAHASIA/, url)
  }
})
