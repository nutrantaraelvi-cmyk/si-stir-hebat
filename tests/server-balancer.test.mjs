import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBalancer } from '../scripts/server/balancer.mjs'
import { startServer } from '../scripts/server/start.mjs'

const bersihkan = []
after(async () => { for (const tutup of bersihkan.reverse()) await tutup() })

async function dengarkan(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  bersihkan.push(() => { server.closeAllConnections(); server.close() })
  return server.address().port
}
/** Replika tiruan di proses ini; `jawab` boleh diganti untuk meniru kerusakan. */
const replika = jawab => dengarkan(createServer(jawab))
const sehat = nama => (_req, res) => { res.setHeader('ETag', '"v1"'); res.end(`dari ${nama}`) }

async function penyeimbang(ports, opsi = {}) {
  const balancer = createBalancer({ timeoutMs: 300, restMs: 60_000, ...opsi })
  for (const port of ports) balancer.add(port)
  const url = `http://127.0.0.1:${await dengarkan(createServer(balancer.handle))}`
  return { balancer, url }
}
const ambil = async (url, opsi) => { const res = await fetch(url, opsi); return { status: res.status, headers: res.headers, isi: await res.text() } }

test('permintaan dibagi rata ke semua replika', async () => {
  const { url } = await penyeimbang([await replika(sehat('a')), await replika(sehat('b')), await replika(sehat('c'))])
  const hitung = {}
  for (let i = 0; i < 30; i++) { const { isi } = await ambil(url); hitung[isi] = (hitung[isi] ?? 0) + 1 }
  assert.deepEqual(hitung, { 'dari a': 10, 'dari b': 10, 'dari c': 10 })
})

test('replika yang sibuk tidak diberi permintaan baru', async () => {
  let lepas
  const tertahan = new Promise(resolve => { lepas = resolve })
  const { url } = await penyeimbang([
    await replika(async (_req, res) => { await tertahan; res.end('lambat') }),
    await replika(sehat('cepat')),
  ], { timeoutMs: 5000 })
  const lambat = ambil(url)
  await new Promise(resolve => setTimeout(resolve, 50))
  for (let i = 0; i < 5; i++) assert.equal((await ambil(url)).isi, 'dari cepat')
  lepas()
  assert.equal((await lambat).isi, 'lambat')
})

for (const { nama, rusak } of [
  { nama: 'menutup koneksi', rusak: (_req, res) => res.socket.destroy() },
  { nama: 'mati di tengah pengiriman', rusak: (_req, res) => { res.setHeader('Content-Length', 1000); res.write('separuh'); setTimeout(() => res.socket.destroy(), 10) } },
  { nama: 'menggantung', rusak: () => {} },
  { nama: 'menjawab 500', rusak: (_req, res) => { res.statusCode = 500; res.end('galat') } },
]) {
  test(`replika yang ${nama} digantikan replika lain tanpa terlihat pengguna`, async () => {
    let dicoba = 0
    const { url } = await penyeimbang([await replika((req, res) => { dicoba += 1; rusak(req, res) }), await replika(sehat('cadangan'))])
    for (let i = 0; i < 4; i++) assert.deepEqual(await ambil(url).then(({ status, isi }) => [status, isi]), [200, 'dari cadangan'])
    assert.equal(dicoba, 1, 'replika rusak diistirahatkan setelah gagal sekali')
  })
}

test('replika yang diistirahatkan dicoba lagi bila tidak ada pilihan lain', async () => {
  let rusak = true
  const { url } = await penyeimbang([await replika((req, res) => rusak ? res.socket.destroy() : sehat('pulih')(req, res))])
  const gagal = await ambil(url)
  assert.equal(gagal.status, 503)
  assert.equal(gagal.headers.get('retry-after'), '2')
  assert.equal(gagal.headers.get('cache-control'), 'no-store')
  assert.match(gagal.isi, /coba lagi/i)
  rusak = false
  assert.equal((await ambil(url)).isi, 'dari pulih')
})

test('replika yang terus gagal makin jarang dicoba, lalu normal lagi setelah pulih', async () => {
  let rusak = true
  let dicoba = 0
  const { url } = await penyeimbang([await replika((req, res) => { dicoba += 1; if (rusak) res.socket.destroy(); else sehat('pulih')(req, res) }), await replika(sehat('cadangan'))], { restMs: 40 })
  const selama = async ms => { const awal = dicoba; const batas = Date.now() + ms; while (Date.now() < batas) await ambil(url); return dicoba - awal }
  // Istirahat 40, 80, 160, 320 ms; tanpa penggandaan ada belasan percobaan.
  assert.ok(await selama(600) <= 6)
  rusak = false
  await selama(700)
  assert.ok(await selama(200) > 3)
})

test('status dan header replika diteruskan, termasuk 304', async () => {
  const { url } = await penyeimbang([await replika((req, res) => {
    if (req.headers['if-none-match'] === '"v1"') { res.statusCode = 304; return res.end() }
    res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); res.end(`${req.method} ${req.url}`)
  })])
  const hilang = await ambil(`${url}/assets/x.js?a=1`)
  assert.deepEqual([hilang.status, hilang.headers.get('cache-control'), hilang.isi], [404, 'no-store', 'GET /assets/x.js?a=1'])
  assert.equal((await ambil(url, { headers: { 'If-None-Match': '"v1"' } })).status, 304)
})

async function situsContoh() {
  const folder = await mkdtemp(join(tmpdir(), 'si-stir-server-'))
  bersihkan.push(() => rm(folder, { recursive: true, force: true }))
  await mkdir(join(folder, 'assets'))
  await writeFile(join(folder, 'index.html'), '<!doctype html><div id="root"></div>')
  await writeFile(join(folder, 'assets', 'app.js'), 'x'.repeat(200_000))
  await writeFile(join(folder, '_headers'), '/*\n  X-Frame-Options: DENY\n')
  return folder
}

test('mematikan replika di tengah beban: tidak ada permintaan yang gagal, dan penggantinya hidup lagi', async () => {
  const server = await startServer({ folder: await situsContoh(), replicas: 3, port: 0 })
  bersihkan.push(() => server.stop())
  const awal = server.replicas().map(item => item.pid)
  assert.equal(new Set(awal).size, 3)
  let selesai = false
  const hasil = []
  const pengguna = Array.from({ length: 12 }, async () => {
    while (!selesai) hasil.push(await ambil(`${server.url}/assets/app.js`).then(({ status, isi }) => `${status}:${isi.length}`, error => String(error)))
  })
  // Menunggu jumlah permintaan, bukan lama waktu, supaya mesin yang sibuk tidak menggagalkan tes.
  const tunggu = async terpenuhi => {
    const batas = Date.now() + 15_000
    while (!terpenuhi() && Date.now() < batas) await new Promise(resolve => setTimeout(resolve, 20))
  }
  await tunggu(() => hasil.length >= 30)
  const sebelumMati = hasil.length
  process.kill(awal[0], 'SIGKILL')
  process.kill(awal[1], 'SIGKILL')
  const pulih = () => server.replicas().length === 3 && !server.replicas().some(({ pid }) => pid === awal[0] || pid === awal[1])
  await tunggu(() => pulih() && hasil.length >= sebelumMati + 30)
  selesai = true
  await Promise.all(pengguna)
  assert.deepEqual([...new Set(hasil)], ['200:200000'], `${hasil.length} permintaan`)
  assert.ok(hasil.length >= sebelumMati + 30, 'tetap melayani setelah dua replika mati')
  assert.ok(pulih(), 'dua replika pengganti sudah melayani')
  assert.ok(server.replicas().some(({ pid }) => pid === awal[2]), 'replika yang sehat tidak ikut dimulai ulang')
})

test('berhenti mematikan semua replika', async () => {
  const server = await startServer({ folder: await situsContoh(), replicas: 2, port: 0 })
  const pids = server.replicas().map(item => item.pid)
  assert.equal((await ambil(server.url)).headers.get('x-frame-options'), 'DENY')
  await server.stop()
  await assert.rejects(ambil(server.url))
  for (const pid of pids) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' })
})

test('jaringan sekolah hanya dilayani lewat HTTPS; pengaturan yang salah ditolak', async () => {
  const folder = await situsContoh()
  await assert.rejects(startServer({ folder, host: '0.0.0.0', port: 0 }), /HTTPS/)
  await assert.rejects(startServer({ folder, host: '192.168.1.5', port: 0 }), /HTTPS/)
  await assert.rejects(startServer({ folder, replicas: 0, port: 0 }), /replika/i)
  const jalankan = (...opsi) => spawnSync(process.execPath, ['scripts/server/start.mjs', '--folder', folder, '--port', '0', ...opsi], { encoding: 'utf8', timeout: 5_000 })
  const separuh = jalankan('--cert', 'sekolah.pem')
  assert.equal(separuh.status, 1)
  assert.match(separuh.stderr, /--cert dan --key/)
  await assert.rejects(startServer({ folder: join(folder, 'kosong'), port: 0 }), /npm run build/)
})
