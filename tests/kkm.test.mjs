import assert from 'node:assert/strict'
import test from 'node:test'
import { KKM_DEFAULT, ambilKkm, labelKetuntasan, statusKetuntasan } from '../src/lib/kkm.ts'

test('statusKetuntasan applies KKM threshold with decimal precision', () => {
  assert.equal(statusKetuntasan(74.99, 100, 75), 'belum_tuntas')
  assert.equal(statusKetuntasan(75, 100, 75), 'tuntas')
  assert.equal(statusKetuntasan(75.01, 100, 75), 'tuntas')
  assert.equal(KKM_DEFAULT, 75)
})

test('statusKetuntasan supports decimal maximum and zero scores', () => {
  assert.equal(statusKetuntasan(67.5, 90, 75), 'tuntas')
  assert.equal(statusKetuntasan(0, 100, 75), 'belum_tuntas')
  assert.equal(statusKetuntasan(0, 0, 75), 'belum_dinilai')
})

test('statusKetuntasan marks missing values as belum dinilai', () => {
  assert.equal(statusKetuntasan(null, 100, 75), 'belum_dinilai')
  assert.equal(statusKetuntasan(undefined, 100, 75), 'belum_dinilai')
  assert.equal(statusKetuntasan(80, null, 75), 'belum_dinilai')
})

test('nilai tepat KKM selalu tuntas untuk setiap KKM 0-100', () => {
  for (let kkm = 0; kkm <= 100; kkm++) {
    assert.equal(statusKetuntasan(kkm, 100, kkm), 'tuntas', `KKM ${kkm}`)
    if (kkm > 0) assert.equal(statusKetuntasan(kkm - 0.01, 100, kkm), 'belum_tuntas', `di bawah KKM ${kkm}`)
  }
})

test('label mengikuti KKM yang diberikan, bukan angka 75', () => {
  assert.equal(labelKetuntasan(70, 100, 70), 'Tuntas')
  assert.equal(labelKetuntasan(70, 100, 72.5), 'Belum tuntas')
  assert.equal(labelKetuntasan(null, 100, 70), 'Belum dinilai')
})

const clientReturning = result => {
  const query = { select: () => query, eq: () => query, abortSignal: () => query, maybeSingle: async () => result }
  return { from: () => query }
}

test('KKM dibaca dari database; baris kosong memakai bawaan dan galat tidak disembunyikan', async () => {
  const signal = new AbortController().signal
  assert.equal(await ambilKkm(clientReturning({ data: { kkm: '72.50' }, error: null }), signal), 72.5)
  assert.equal(await ambilKkm(clientReturning({ data: { kkm: 0 }, error: null }), signal), 0)
  assert.equal(await ambilKkm(clientReturning({ data: null, error: null }), signal), KKM_DEFAULT)
  await assert.rejects(ambilKkm(clientReturning({ data: null, error: { code: '42501' } }), signal))
})
