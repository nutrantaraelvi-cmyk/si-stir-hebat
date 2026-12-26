import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ApiError, normalisasiError, pesanUntukPengguna,
  PAGE_SIZE, validasiHalaman, rentangHalaman, potongSentinel,
  bacaRecord, bacaArray, bacaString, bacaJumlah, bacaPilihan,
  denganRetry,
} from '../src/lib/api/index.ts'

const pg = (code, message = 'raw backend text: table secret_column') => ({ code, message, details: 'd', hint: 'h' })

test('ApiError carries code, retryable flag and original cause', () => {
  const cause = new Error('raw')
  const error = new ApiError('network', 'Pesan', { cause })
  assert.ok(error instanceof Error)
  assert.equal(error.name, 'ApiError')
  assert.equal(error.code, 'network')
  assert.equal(error.retryable, true)
  assert.equal(error.cause, cause)
  assert.equal(new ApiError('forbidden').retryable, false)
  assert.equal(new ApiError('forbidden').message, pesanUntukPengguna('forbidden'))
})

test('normalisasiError maps Postgres and PostgREST codes', () => {
  const cases = [
    ['42501', 'forbidden'], ['PGRST301', 'unauthenticated'], ['PGRST302', 'unauthenticated'],
    ['PGRST303', 'unauthenticated'], ['PGRST116', 'not_found'], ['23505', 'conflict'],
    ['40001', 'conflict'], ['23514', 'invalid_input'], ['23502', 'invalid_input'],
    ['23503', 'invalid_input'], ['22P02', 'invalid_input'], ['22001', 'invalid_input'],
    ['22023', 'invalid_input'], ['P0001', 'invalid_input'], ['55000', 'invalid_input'],
    ['57014', 'timeout'], ['PGRST000', 'server'], ['PGRST001', 'server'], ['PGRST002', 'server'],
  ]
  for (const [code, expected] of cases) {
    const result = normalisasiError(pg(code))
    assert.equal(result.code, expected, code)
  }
})

test('normalisasiError never exposes raw backend text to the user', () => {
  for (const code of ['42501', '23505', '23514', 'P0001', 'XX000']) {
    const result = normalisasiError(pg(code))
    assert.doesNotMatch(result.message, /secret_column|raw backend/)
    assert.equal(result.cause.code, code)
  }
})

test('normalisasiError maps HTTP status when no SQL code is present', () => {
  const cases = [[0, 'network'], [401, 'unauthenticated'], [403, 'forbidden'], [404, 'not_found'], [409, 'conflict'],
    [429, 'rate_limited'], [408, 'timeout'], [504, 'timeout'], [500, 'server'], [503, 'server']]
  for (const [status, expected] of cases) assert.equal(normalisasiError({ status, message: 'x' }).code, expected, String(status))
  assert.equal(normalisasiError({ status: 503 }).retryable, true)
  assert.equal(normalisasiError({ status: 429 }).retryable, true)
  assert.equal(normalisasiError({ status: 403 }).retryable, false)
})

test('normalisasiError recognises network failures, offline state and aborts', () => {
  for (const message of ['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed', 'fetch failed']) {
    const result = normalisasiError(new TypeError(message))
    assert.equal(result.code, 'network', message)
    assert.equal(result.retryable, true)
  }
  assert.equal(normalisasiError(pg('42501'), { online: false }).code, 'network')
  const abort = new Error('aborted')
  abort.name = 'AbortError'
  assert.equal(normalisasiError(abort).code, 'aborted')
  assert.equal(normalisasiError(abort).retryable, false)
  const domAbort = { name: 'AbortError', message: 'signal is aborted without reason' }
  assert.equal(normalisasiError(domAbort).code, 'aborted')
  // supabase-js returns fetch failures as plain objects instead of throwing
  assert.equal(normalisasiError({ message: 'AbortError: signal is aborted', details: '', hint: '', code: '20' }).code, 'aborted')
  assert.equal(normalisasiError({ message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }).code, 'network')
})

test('normalisasiError keeps ApiError as is and treats unknown input as unknown', () => {
  const original = new ApiError('conflict')
  assert.equal(normalisasiError(original), original)
  for (const value of [undefined, null, 'string', 42, {}, new Error('boom')]) {
    const result = normalisasiError(value)
    assert.equal(result.code, 'unknown')
    assert.equal(result.retryable, false)
    assert.doesNotMatch(result.message, /boom/)
  }
})

test('normalisasiError accepts domain messages keyed by SQL code or ApiError code', () => {
  const pesan = { '23505': 'Masih ada pengajuan yang menunggu.', forbidden: 'Akun ini tidak dapat menyetujui.' }
  assert.equal(normalisasiError(pg('23505'), { pesan }).message, 'Masih ada pengajuan yang menunggu.')
  assert.equal(normalisasiError(pg('42501'), { pesan }).message, 'Akun ini tidak dapat menyetujui.')
  assert.equal(normalisasiError(pg('23505'), { pesan }).code, 'conflict')
  assert.equal(normalisasiError(pg('23514'), { pesan }).message, pesanUntukPengguna('invalid_input'))
})

test('every error code has a non-empty Indonesian message', () => {
  const codes = ['invalid_input', 'invalid_response', 'unauthenticated', 'forbidden', 'not_found', 'conflict',
    'rate_limited', 'network', 'timeout', 'server', 'aborted', 'unknown']
  for (const code of codes) assert.ok(pesanUntukPengguna(code).length > 10, code)
})

test('validasiHalaman accepts 0..10000 integers only', () => {
  assert.equal(validasiHalaman(0), 0)
  assert.equal(validasiHalaman(10000), 10000)
  for (const value of [-1, 10001, 1.5, Number.NaN, Infinity, '1', null]) {
    assert.throws(() => validasiHalaman(value), error => error instanceof ApiError && error.code === 'invalid_input', String(value))
  }
})

test('rentangHalaman requests one sentinel row beyond the page', () => {
  assert.equal(PAGE_SIZE, 25)
  assert.deepEqual(rentangHalaman(0), [0, 25])
  assert.deepEqual(rentangHalaman(2), [50, 75])
  assert.deepEqual(rentangHalaman(1, 10), [10, 20])
  assert.throws(() => rentangHalaman(-1))
  assert.throws(() => rentangHalaman(0, 0))
  assert.throws(() => rentangHalaman(0, 101))
})

test('potongSentinel trims the sentinel and reports hasMore without mutating input', () => {
  const full = Array.from({ length: 26 }, (_, index) => index)
  const frozen = Object.freeze([...full])
  const page = potongSentinel(frozen)
  assert.equal(page.items.length, 25)
  assert.equal(page.hasMore, true)
  assert.equal(frozen.length, 26)
  assert.deepEqual(potongSentinel([1, 2]), { items: [1, 2], hasMore: false })
  assert.deepEqual(potongSentinel(null), { items: [], hasMore: false })
  assert.deepEqual(potongSentinel([1, 2, 3], 2), { items: [1, 2], hasMore: true })
})

test('parse helpers accept valid shapes', () => {
  assert.deepEqual(bacaRecord({ a: 1 }, 'Data'), { a: 1 })
  assert.deepEqual(bacaArray([1, 2], 'Daftar', 3), [1, 2])
  assert.equal(bacaString('x', 'Nama'), 'x')
  assert.equal(bacaJumlah(0, 'Jumlah'), 0)
  assert.equal(bacaPilihan('a', ['a', 'b'], 'Peran'), 'a')
})

test('parse helpers reject invalid shapes with invalid_response', () => {
  const isInvalid = label => error => error instanceof ApiError && error.code === 'invalid_response' && error.message === `${label} tidak valid.`
  for (const value of [null, [], 'x', 1]) assert.throws(() => bacaRecord(value, 'Data'), isInvalid('Data'))
  assert.throws(() => bacaArray({}, 'Daftar'), isInvalid('Daftar'))
  assert.throws(() => bacaArray([1, 2, 3, 4], 'Daftar', 3), isInvalid('Daftar'))
  assert.throws(() => bacaString(1, 'Nama'), isInvalid('Nama'))
  for (const value of [-1, 1.5, '1', Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => bacaJumlah(value, 'Jumlah'), isInvalid('Jumlah'))
  assert.throws(() => bacaPilihan('c', ['a', 'b'], 'Peran'), isInvalid('Peran'))
})

const noSleep = { sleep: async () => {}, random: () => 0.5 }

test('denganRetry retries retryable errors with backoff then succeeds', async () => {
  const waits = []
  let calls = 0
  const result = await denganRetry(async () => {
    calls += 1
    if (calls < 3) throw new TypeError('Failed to fetch')
    return 'ok'
  }, { sleep: async ms => { waits.push(ms) }, random: () => 0.5 })
  assert.equal(result, 'ok')
  assert.equal(calls, 3)
  assert.deepEqual(waits, [300, 900])
})

test('denganRetry applies bounded jitter', async () => {
  const waits = []
  let calls = 0
  await assert.rejects(denganRetry(async () => { calls += 1; throw { status: 503 } },
    { sleep: async ms => { waits.push(ms) }, random: () => 1 }))
  assert.equal(calls, 3)
  assert.deepEqual(waits, [360, 1080])
})

test('denganRetry does not retry non-retryable errors and throws ApiError', async () => {
  let calls = 0
  await assert.rejects(denganRetry(async () => { calls += 1; throw pg('42501') }, noSleep),
    error => error instanceof ApiError && error.code === 'forbidden')
  assert.equal(calls, 1)
})

test('denganRetry gives up after the configured retries', async () => {
  let calls = 0
  await assert.rejects(denganRetry(async () => { calls += 1; throw new TypeError('Failed to fetch') }, { ...noSleep, retries: 1 }),
    error => error.code === 'network')
  assert.equal(calls, 2)
})

test('denganRetry stops when the signal is aborted', async () => {
  const controller = new AbortController()
  let calls = 0
  await assert.rejects(denganRetry(async () => {
    calls += 1
    controller.abort()
    throw new TypeError('Failed to fetch')
  }, { ...noSleep, signal: controller.signal }), error => error.code === 'aborted')
  assert.equal(calls, 1)
  await assert.rejects(denganRetry(async () => 'never', { ...noSleep, signal: controller.signal }), error => error.code === 'aborted')
  assert.equal(calls, 1)
})

test('denganRetry passes the attempt number and rejects invalid options', async () => {
  const attempts = []
  await denganRetry(async attempt => { attempts.push(attempt); if (attempt === 0) throw { status: 500 }; return 1 }, noSleep)
  assert.deepEqual(attempts, [0, 1])
  await assert.rejects(denganRetry(async () => 1, { retries: -1 }))
  await assert.rejects(denganRetry(async () => 1, { retries: 6 }))
})
