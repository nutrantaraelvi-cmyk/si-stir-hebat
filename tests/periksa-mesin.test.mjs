import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { paketTidakCocok, periksaMemori, periksaNode, periksaPort, periksaServer } from '../scripts/periksa-mesin.mjs'

const config = { url: 'https://school-abc.supabase.co', key: 'sb_publishable_abcdefghijklmnopqrstuv_12345678' }
const tidakAda = async () => { throw Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }) }

test('versi Node harus sama dengan yang dipakai CI', () => {
  assert.equal(periksaNode('24.23.0', 24).hasil, 'baik')
  const lain = periksaNode('26.1.0', 24)
  assert.equal(lain.hasil, 'masalah')
  assert.match(lain.pesan, /Node 24/)
})

test('paket yang hilang atau beda versi dari package-lock ditemukan', () => {
  const kunci = { packages: {
    '': { dependencies: { react: '^19.1.0' }, devDependencies: { vite: '^6.0.0', eslint: '^9.0.0' } },
    'node_modules/react': { version: '19.2.0' }, 'node_modules/vite': { version: '6.4.0' }, 'node_modules/eslint': { version: '9.1.0' },
  } }
  const terpasang = { react: '19.2.0', vite: '6.0.1' }
  assert.deepEqual(paketTidakCocok(kunci, nama => terpasang[nama]), ['vite', 'eslint'])
})

test('server: konfigurasi kosong, project dijeda, internet putus, dan server macet dibedakan', async () => {
  const kosong = await periksaServer(null)
  assert.match(kosong.pesan, /\.env\.local/)

  const dijeda = await periksaServer(config, { cari: async host => { if (host !== 'supabase.com') await tidakAda() } })
  assert.equal(dijeda.hasil, 'masalah')
  assert.match(dijeda.pesan, /dijeda/)

  const putus = await periksaServer(config, { cari: tidakAda })
  assert.match(putus.pesan, /internet/)
  assert.doesNotMatch(putus.pesan, /dijeda/)

  const macet = await periksaServer(config, { cari: async () => {}, ambil: async () => { throw new DOMException('', 'TimeoutError') } })
  assert.match(macet.pesan, /tidak menjawab/)
  const rusak = await periksaServer(config, { cari: async () => {}, ambil: async () => new Response('', { status: 503 }) })
  assert.match(rusak.pesan, /HTTP 503/)
  const sehat = await periksaServer(config, { cari: async () => {}, ambil: async () => new Response('{}') })
  assert.equal(sehat.hasil, 'baik')

  for (const { pesan } of [kosong, dijeda, putus, macet, rusak, sehat]) assert.doesNotMatch(pesan, /school-abc|sb_publishable/, 'alamat dan kunci tidak ditampilkan')
})

test('memori sempit dan port yang sedang dipakai diberi peringatan', async () => {
  assert.equal(periksaMemori(6e9).hasil, 'baik')
  assert.equal(periksaMemori(1.2e9).hasil, 'perhatian')

  const lain = createServer().listen(0, '127.0.0.1')
  await once(lain, 'listening')
  const { port } = lain.address()
  assert.match((await periksaPort([port])).pesan, new RegExp(String(port)))
  lain.close()
  await once(lain, 'close')
  assert.equal((await periksaPort([port])).hasil, 'baik')
})
