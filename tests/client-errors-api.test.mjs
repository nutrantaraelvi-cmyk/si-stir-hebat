import test from 'node:test'
import assert from 'node:assert/strict'
import { CLIENT_ERROR_LIMIT, daftarGalatAplikasi } from '../src/features/audit/client-errors-api.ts'

function fakeClient(result) {
  const calls = []
  const builder = {
    select: columns => { calls.push(['select', columns]); return builder },
    order: (column, options) => { calls.push(['order', column, options.ascending]); return builder },
    limit: count => { calls.push(['limit', count]); return Promise.resolve(result) },
  }
  return { calls, from: table => { calls.push(['from', table]); return builder } }
}
const rows = count => Array.from({ length: count }, (_, index) => ({ id: index + 1, message: 'x', path: '/', source: 'window', created_at: '2026-12-24T00:00:00Z' }))

test('daftar galat mengambil satu baris lebih untuk mendeteksi sisa data', async () => {
  const client = fakeClient({ data: rows(CLIENT_ERROR_LIMIT + 1), error: null })
  const result = await daftarGalatAplikasi(client)
  assert.equal(result.items.length, CLIENT_ERROR_LIMIT)
  assert.equal(result.hasMore, true)
  assert.deepEqual(client.calls.at(-1), ['limit', CLIENT_ERROR_LIMIT + 1])
})

test('daftar galat tidak meminta akun pelapor maupun jejak tumpukan', async () => {
  const client = fakeClient({ data: rows(1), error: null })
  assert.equal((await daftarGalatAplikasi(client)).hasMore, false)
  const columns = client.calls.find(([name]) => name === 'select')[1].split(',')
  assert.equal(columns.includes('reporter_id'), false)
  assert.equal(columns.includes('stack'), false)
})

test('galat dari database diteruskan ke pemanggil', async () => {
  const failure = { code: '42501', message: 'ditolak' }
  await assert.rejects(daftarGalatAplikasi(fakeClient({ data: null, error: failure })), failure)
})
