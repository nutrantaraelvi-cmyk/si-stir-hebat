import test from 'node:test'
import assert from 'node:assert/strict'
import { createErrorReporter, errorParts, installGlobalErrorReporting, sanitizePath, scrubText } from '../src/lib/error-reporting.ts'

test('scrubText menyamarkan email, token, dan deret angka panjang', () => {
  const text = 'Gagal untuk budi@sekolah.id token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc NISN 0123456789 kelas 5'
  const scrubbed = scrubText(text, 500)
  assert.equal(scrubbed.includes('budi@sekolah.id'), false)
  assert.equal(scrubbed.includes('eyJhbGci'), false)
  assert.equal(scrubbed.includes('0123456789'), false)
  assert.match(scrubbed, /\[email\]/)
  assert.match(scrubbed, /\[token\]/)
  assert.match(scrubbed, /\[angka\]/)
  assert.match(scrubbed, /kelas 5/)
})

test('scrubText menyamarkan nomor telepon berpemisah dan email di URL', () => {
  assert.equal(scrubText('Hubungi 0812-3456-7890 atau +62 812 3456 7890', 500), 'Hubungi [angka] atau +[angka]')
  assert.equal(scrubText('?email=budi%40contoh.id', 500), '[email]')
})

test('scrubText membiarkan baris stack Safari, Firefox, dan Chrome tetap terbaca', () => {
  const frames = [
    'simpan@https://aplikasi.test/assets/index-BxY.js:1:234567',
    '    at simpan (https://aplikasi.test/assets/index-BxY.js:12:1234567)',
    '@https://aplikasi.test/node_modules/@supabase/client.js:40:9',
  ].join('\n')
  assert.equal(scrubText(frames, 500), frames)
})

test('scrubText memotong teks sesuai batas dan menerima nilai kosong', () => {
  assert.equal(scrubText('a'.repeat(50), 10).length, 10)
  assert.equal(scrubText('', 10), '')
})

test('sanitizePath membuang query, hash, UUID, dan angka di segmen', () => {
  assert.equal(sanitizePath('https://x.id/materi?token=rahasia#a'), '/materi')
  assert.equal(sanitizePath('https://x.id/sekolah/20000000-0000-4000-8000-000000000001/12345'), '/sekolah/:id/:n')
  assert.equal(sanitizePath('bukan url sama sekali'), '/bukan%20url%20sama%20sekali'.slice(0, 200))
  assert.ok(sanitizePath(`https://x.id/${'a'.repeat(400)}`).length <= 200)
})

test('errorParts membaca Error, string, dan nilai lain', () => {
  const error = new Error('Rusak')
  assert.equal(errorParts(error).message, 'Rusak')
  assert.ok(errorParts(error).stack.length > 0)
  assert.deepEqual(errorParts('teks'), { message: 'teks', stack: '' })
  assert.deepEqual(errorParts({ code: '42501', message: 'permission denied' }), { message: '42501: permission denied', stack: '' })
  assert.equal(errorParts({ message: 'putus' }).message, 'putus')
  assert.equal(errorParts(null).message, 'Galat tidak dikenal')
  assert.equal(errorParts({ a: 1 }).message, 'Galat tidak dikenal')
  assert.equal(errorParts(undefined).message, 'Galat tidak dikenal')
})

test('reporter mengirim laporan tersamar dan membatasi jumlah per sesi', async () => {
  const sent = []
  const report = createErrorReporter({ send: async item => { sent.push(item) }, maxPerSession: 2, dedupeMs: 0 })
  assert.equal(await report(new Error('a@b.id rusak'), 'window', 'https://x.id/akun?x=1'), true)
  assert.equal(await report(new Error('dua'), 'promise', 'https://x.id/'), true)
  assert.equal(await report(new Error('tiga'), 'promise', 'https://x.id/'), false)
  assert.equal(sent.length, 2)
  assert.deepEqual(Object.keys(sent[0]).sort(), ['message', 'path', 'source', 'stack'])
  assert.equal(sent[0].message, '[email] rusak')
  assert.equal(sent[0].path, '/akun')
  assert.equal(sent[0].source, 'window')
})

test('reporter tidak mengirim galat yang sama berulang dalam jendela dedupe', async () => {
  let clock = 1000
  const sent = []
  const report = createErrorReporter({ send: async item => { sent.push(item) }, dedupeMs: 60_000, now: () => clock })
  await report(new Error('sama'), 'window', 'https://x.id/a')
  await report(new Error('sama'), 'window', 'https://x.id/a')
  clock += 60_001
  await report(new Error('sama'), 'window', 'https://x.id/a')
  assert.equal(sent.length, 2)
})

test('kegagalan pengiriman ditelan agar tidak memicu galat baru', async () => {
  const report = createErrorReporter({ send: async () => { throw new Error('offline') } })
  assert.equal(await report(new Error('x'), 'window', 'https://x.id/'), false)
})

test('laporan yang gagal terkirim tidak memakan jatah sesi', async () => {
  let online = false
  const report = createErrorReporter({ send: async () => { if (!online) throw new Error('offline') }, maxPerSession: 1 })
  assert.equal(await report(new Error('satu'), 'window', 'https://x.id/'), false)
  online = true
  assert.equal(await report(new Error('dua'), 'window', 'https://x.id/'), true)
  assert.equal(await report(new Error('tiga'), 'window', 'https://x.id/'), false)
})

test('installGlobalErrorReporting memasang dan melepas pendengar error dan unhandledrejection', async () => {
  const target = new EventTarget()
  const calls = []
  const stop = installGlobalErrorReporting(target, (error, source) => { calls.push([errorParts(error).message, source]); return Promise.resolve(true) }, () => 'https://x.id/')
  const errorEvent = new Event('error')
  errorEvent.error = new Error('jendela')
  target.dispatchEvent(errorEvent)
  const rejection = new Event('unhandledrejection')
  rejection.reason = new Error('janji')
  target.dispatchEvent(rejection)
  stop()
  target.dispatchEvent(errorEvent)
  assert.deepEqual(calls, [['jendela', 'window'], ['janji', 'promise']])
})
