import test from 'node:test'
import assert from 'node:assert/strict'
import { buatCacheKueri } from '../src/lib/api/cache.ts'

const jam = (awal = 0) => {
  const state = { t: awal }
  return { now: () => state.t, maju: ms => { state.t += ms } }
}

const tunda = () => {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

test('cache-aside: hit dalam TTL tidak memanggil loader lagi', async () => {
  const waktu = jam()
  const cache = buatCacheKueri({ now: waktu.now })
  let panggilan = 0
  const loader = async () => { panggilan += 1; return 'teacher' }
  assert.equal(await cache.ambil('peran:u1', loader, { ttlMs: 1000 }), 'teacher')
  waktu.maju(999)
  assert.equal(await cache.ambil('peran:u1', loader, { ttlMs: 1000 }), 'teacher')
  assert.equal(panggilan, 1)
})

test('TTL habis: loader dipanggil ulang', async () => {
  const waktu = jam()
  const cache = buatCacheKueri({ now: waktu.now })
  let panggilan = 0
  const loader = async () => { panggilan += 1; return panggilan }
  await cache.ambil('k', loader, { ttlMs: 1000 })
  waktu.maju(1000)
  assert.equal(await cache.ambil('k', loader, { ttlMs: 1000 }), 2)
})

test('stampede: permintaan serentak berbagi satu panggilan loader', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  const d = tunda()
  let panggilan = 0
  const loader = () => { panggilan += 1; return d.promise }
  const a = cache.ambil('k', loader, { ttlMs: 1000 })
  const b = cache.ambil('k', loader, { ttlMs: 1000 })
  d.resolve('admin')
  assert.deepEqual(await Promise.all([a, b]), ['admin', 'admin'])
  assert.equal(panggilan, 1)
})

test('galat tidak disimpan: percobaan berikutnya memanggil loader lagi', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  let panggilan = 0
  const loader = async () => { panggilan += 1; if (panggilan === 1) throw new Error('jaringan'); return 'ok' }
  await assert.rejects(cache.ambil('k', loader, { ttlMs: 1000 }), /jaringan/)
  assert.equal(await cache.ambil('k', loader, { ttlMs: 1000 }), 'ok')
  assert.equal(panggilan, 2)
})

test('abort satu pemanggil tidak membatalkan pemanggil lain yang berbagi muatan', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  const d = tunda()
  const controller = new AbortController()
  const a = cache.ambil('k', () => d.promise, { ttlMs: 1000, signal: controller.signal })
  const b = cache.ambil('k', () => d.promise, { ttlMs: 1000 })
  controller.abort()
  await assert.rejects(a, error => error.name === 'AbortError')
  d.resolve('guru')
  assert.equal(await b, 'guru')
})

test('signal yang sudah abort langsung ditolak tanpa memanggil loader', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  let panggilan = 0
  await assert.rejects(cache.ambil('k', async () => { panggilan += 1 }, { ttlMs: 1000, signal: AbortSignal.abort() }),
    error => error.name === 'AbortError')
  assert.equal(panggilan, 0)
})

test('hapus(): entri dibuang dan muatan yang sedang berjalan tidak mengisi ulang data basi', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  const lama = tunda()
  const pertama = cache.ambil('k', () => lama.promise, { ttlMs: 1000 })
  cache.hapus('k')
  lama.resolve('basi')
  assert.equal(await pertama, 'basi')
  assert.equal(await cache.ambil('k', async () => 'baru', { ttlMs: 1000 }), 'baru')
})

test('kosongkan(): semua entri dibuang (dipakai saat keluar atau ganti akun)', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  await cache.ambil('a', async () => 1, { ttlMs: 1000 })
  await cache.ambil('b', async () => 2, { ttlMs: 1000 })
  cache.kosongkan()
  assert.equal(await cache.ambil('a', async () => 10, { ttlMs: 1000 }), 10)
  assert.equal(await cache.ambil('b', async () => 20, { ttlMs: 1000 }), 20)
})

test('kosongkan() saat muatan berjalan: hasil lama tidak masuk ke cache akun baru', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  const lama = tunda()
  void cache.ambil('k', () => lama.promise, { ttlMs: 1000 }).catch(() => {})
  cache.kosongkan()
  lama.resolve('akun-lama')
  await lama.promise
  assert.equal(await cache.ambil('k', async () => 'akun-baru', { ttlMs: 1000 }), 'akun-baru')
})

test('segarkan: lewati cache dan simpan hasil baru (tombol Coba lagi)', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  await cache.ambil('k', async () => 'pending', { ttlMs: 1000 })
  assert.equal(await cache.ambil('k', async () => 'teacher', { ttlMs: 1000, segarkan: true }), 'teacher')
  assert.equal(await cache.ambil('k', async () => 'x', { ttlMs: 1000 }), 'teacher')
})

test('jumlah entri dibatasi: entri tertua dibuang lebih dulu', async () => {
  const cache = buatCacheKueri({ now: jam().now, maksEntri: 2 })
  await cache.ambil('a', async () => 1, { ttlMs: 1000 })
  await cache.ambil('b', async () => 2, { ttlMs: 1000 })
  await cache.ambil('c', async () => 3, { ttlMs: 1000 })
  assert.equal(await cache.ambil('a', async () => 'muat-ulang', { ttlMs: 1000 }), 'muat-ulang')
  assert.equal(await cache.ambil('c', async () => 'x', { ttlMs: 1000 }), 3)
})

test('TTL tidak valid ditolak', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  await assert.rejects(cache.ambil('k', async () => 1, { ttlMs: 0 }), /TTL/)
  await assert.rejects(cache.ambil('k', async () => 1, { ttlMs: Number.NaN }), /TTL/)
})

test('layakSimpan: jawaban sementara dibagi selama dimuat tetapi tidak disimpan', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  const d = tunda()
  let panggilan = 0
  const loader = () => { panggilan += 1; return panggilan === 1 ? d.promise : Promise.resolve('teacher') }
  const opsi = { ttlMs: 1000, layakSimpan: peran => peran !== 'pending' }
  const a = cache.ambil('peran:u1', loader, opsi)
  const b = cache.ambil('peran:u1', loader, opsi)
  d.resolve('pending')
  assert.deepEqual(await Promise.all([a, b]), ['pending', 'pending'])
  assert.equal(panggilan, 1)
  assert.equal(await cache.ambil('peran:u1', loader, opsi), 'teacher')
  assert.equal(await cache.ambil('peran:u1', loader, opsi), 'teacher')
  assert.equal(panggilan, 2)
})

test('hapusAwalan(): hanya kelompok kunci itu yang dibuang', async () => {
  const cache = buatCacheKueri({ now: jam().now })
  await cache.ambil('rujukan:kelas:u1', async () => 1, { ttlMs: 1000 })
  await cache.ambil('rujukan:mapel:u1', async () => 2, { ttlMs: 1000 })
  await cache.ambil('peran:u1', async () => 'teacher', { ttlMs: 1000 })
  cache.hapusAwalan('rujukan:')
  assert.equal(await cache.ambil('rujukan:kelas:u1', async () => 10, { ttlMs: 1000 }), 10)
  assert.equal(await cache.ambil('rujukan:mapel:u1', async () => 20, { ttlMs: 1000 }), 20)
  assert.equal(await cache.ambil('peran:u1', async () => 'x', { ttlMs: 1000 }), 'teacher')
})

test('muatan yang macet tidak menahan permintaan berikutnya selamanya', async () => {
  const waktu = jam()
  const cache = buatCacheKueri({ now: waktu.now })
  const macet = tunda()
  void cache.ambil('peran:u1', () => macet.promise, { ttlMs: 300_000 })
  waktu.maju(30_000)
  assert.equal(await cache.ambil('peran:u1', async () => 'teacher', { ttlMs: 300_000 }), 'teacher')
  macet.resolve('basi')
  await macet.promise
  assert.equal(await cache.ambil('peran:u1', async () => 'lain', { ttlMs: 300_000 }), 'teacher')
})
