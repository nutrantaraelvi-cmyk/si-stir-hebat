import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import {
  buatFetchDenganTimeout, batasWaktuUntuk, TIMEOUT_BAWAAN_MS, TIMEOUT_BERKAS_MS,
  normalisasiError,
} from '../src/lib/api/index.ts'

const BASE = 'https://abc.supabase.co'

/** fetch palsu yang menggantung sampai sinyalnya dibatalkan. */
function fetchMenggantung() {
  const panggilan = []
  const fn = (input, init = {}) => {
    panggilan.push({ input, init })
    return new Promise((_resolve, reject) => {
      const signal = init.signal
      if (signal?.aborted) { reject(signal.reason); return }
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
  }
  return { fn, panggilan }
}

test('batasWaktuUntuk gives storage a longer budget than REST, RPC and auth', () => {
  assert.equal(batasWaktuUntuk(`${BASE}/rest/v1/kelas?select=id`), TIMEOUT_BAWAAN_MS)
  assert.equal(batasWaktuUntuk(`${BASE}/rest/v1/rpc/record_attendance`), TIMEOUT_BAWAAN_MS)
  assert.equal(batasWaktuUntuk(`${BASE}/auth/v1/token?grant_type=password`), TIMEOUT_BAWAAN_MS)
  assert.equal(batasWaktuUntuk(`${BASE}/storage/v1/object/lampiran/a.pdf`), TIMEOUT_BERKAS_MS)
  assert.ok(TIMEOUT_BERKAS_MS > TIMEOUT_BAWAAN_MS)
})

test('fetch is aborted with TimeoutError when the server does not answer in time', async () => {
  const { fn } = fetchMenggantung()
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 20 })
  await assert.rejects(fetchAman(`${BASE}/rest/v1/kelas`), error => error.name === 'TimeoutError')
})

test('a timed-out fetch normalises to a retryable timeout ApiError', async () => {
  const { fn } = fetchMenggantung()
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 10 })
  const error = await fetchAman(`${BASE}/rest/v1/kelas`).catch(e => e)
  const apiError = normalisasiError(error)
  assert.equal(apiError.code, 'timeout')
  assert.equal(apiError.retryable, true)
})

test('supabase-js style wrapped timeout message also maps to timeout', () => {
  const wrapped = { message: 'TimeoutError: Server terlalu lama merespons. Silakan coba lagi.', details: 'stack', code: '' }
  assert.equal(normalisasiError(wrapped).code, 'timeout')
  assert.equal(normalisasiError({ name: 'TimeoutError', message: 'x' }).code, 'timeout')
})

test('caller abort still wins and stays an abort, not a timeout', async () => {
  const { fn } = fetchMenggantung()
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 5_000 })
  const controller = new AbortController()
  const janji = fetchAman(`${BASE}/rest/v1/kelas`, { signal: controller.signal })
  controller.abort()
  const error = await janji.catch(e => e)
  assert.equal(error.name, 'AbortError')
  assert.equal(normalisasiError(error).code, 'aborted')
})

test('an already-aborted caller signal rejects immediately', async () => {
  const { fn } = fetchMenggantung()
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 5_000 })
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(fetchAman(`${BASE}/rest/v1/kelas`, { signal: controller.signal }), e => e.name === 'AbortError')
})

test('successful responses pass through with headers and method intact', async () => {
  const panggilan = []
  const fn = async (input, init) => { panggilan.push({ input, init }); return new Response('ok', { status: 200 }) }
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 1_000 })
  const init = { method: 'POST', headers: { apikey: 'k' }, body: '{}' }
  const response = await fetchAman(`${BASE}/rest/v1/rpc/x`, init)
  assert.equal(await response.text(), 'ok')
  assert.equal(panggilan[0].init.method, 'POST')
  assert.deepEqual(panggilan[0].init.headers, { apikey: 'k' })
  assert.ok(panggilan[0].init.signal instanceof AbortSignal)
  assert.equal(init.signal, undefined, 'caller init must not be mutated')
})

test('budget is chosen from the request URL, including Request and URL inputs', async () => {
  const dilihat = []
  const fn = async () => new Response('ok')
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: url => { dilihat.push(url); return 1_000 } })
  await fetchAman(new URL(`${BASE}/rest/v1/a`))
  await fetchAman(new Request(`${BASE}/storage/v1/object/b`))
  assert.deepEqual(dilihat, [`${BASE}/rest/v1/a`, `${BASE}/storage/v1/object/b`])
})

test('timer is cleared after a fast response so it never fires later', async () => {
  let aborted = false
  const fn = async (_input, init) => {
    init.signal.addEventListener('abort', () => { aborted = true })
    return new Response('ok')
  }
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 15 })
  await fetchAman(`${BASE}/rest/v1/a`)
  await new Promise(resolve => setTimeout(resolve, 40))
  assert.equal(aborted, false)
})

test('old engines that reject with a plain AbortError still report TimeoutError', async () => {
  const fn = (_input, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')), { once: true })
  })
  const fetchAman = buatFetchDenganTimeout(fn, { batasMs: () => 10 })
  const error = await fetchAman(`${BASE}/rest/v1/kelas`).catch(e => e)
  assert.equal(error.name, 'TimeoutError')
  assert.equal(normalisasiError(error).code, 'timeout')
})

test('timeout message is readable Indonesian even with a supabase-js name prefix', async () => {
  const { fn } = fetchMenggantung()
  const error = await buatFetchDenganTimeout(fn, { batasMs: () => 5 })(`${BASE}/rest/v1/a`).catch(e => e)
  assert.match(error.message, /Server terlalu lama merespons/)
})

// supabase-js mengulang pembacaan yang gagal sampai tiga kali dengan jeda 1, 2, lalu 4 detik.
const klien = (fetchAsli, opsi) => createClient(BASE, 'sb_publishable_abcdefghijklmnopqrstuv_12345678', {
  global: { fetch: buatFetchDenganTimeout(fetchAsli, opsi) }, auth: { persistSession: false, autoRefreshToken: false },
})
async function baca(client) {
  const mulai = performance.now()
  const { data, error, status } = await client.from('kelas').select('id')
  return { data, kode: error && normalisasiError({ ...error, status }).code, lamaMs: performance.now() - mulai }
}

test('server yang menggantung dilaporkan setelah satu batas waktu, bukan empat', async () => {
  const { fn, panggilan } = fetchMenggantung()
  const hasil = await baca(klien(fn, { batasMs: () => 50 }))
  assert.equal(hasil.kode, 'timeout')
  assert.equal(panggilan.length, 1)
  assert.ok(hasil.lamaMs < 900, `${hasil.lamaMs} ms`)
})

test('perangkat offline langsung diberi tahu, tanpa menunggu pengulangan', async () => {
  let panggilan = 0
  const putus = async () => { panggilan += 1; throw new TypeError('Failed to fetch') }
  const hasil = await baca(klien(putus, { offline: () => true }))
  assert.equal(hasil.kode, 'network')
  assert.equal(panggilan, 1)
  assert.ok(hasil.lamaMs < 900, `${hasil.lamaMs} ms`)
})

test('gangguan sesaat saat online tetap diulang otomatis', async () => {
  let panggilan = 0
  const sesaat = async () => {
    panggilan += 1
    if (panggilan === 1) throw new TypeError('Failed to fetch')
    return new Response('[{"id":1}]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const hasil = await baca(klien(sesaat, { offline: () => false }))
  assert.deepEqual([hasil.data, hasil.kode, panggilan], [[{ id: 1 }], null, 2])
})
