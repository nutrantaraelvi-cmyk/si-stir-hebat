import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { simpanAbsensi } from '../src/features/attendance/api/student-attendance.ts'
import { keepMarks, unsavedMarks } from '../src/features/attendance/attendance-model.ts'
import { classifySync, enqueueAttendance, isNetworkFailure, parseQueue, readQueue, syncEntry } from '../src/features/attendance/offline-queue.ts'

const changes = [{ id: 'r1', status: 'present', revision: 0, reason: '' }, { id: 'r2', status: 'sick', revision: 2, reason: 'Data Contoh alasan' }]

test('kegagalan jaringan dibedakan dari penolakan server', () => {
  assert.equal(isNetworkFailure({ code: '', message: 'TypeError: Failed to fetch' }, true), true)
  assert.equal(isNetworkFailure({ code: '', message: 'Load failed' }, true), true)
  assert.equal(isNetworkFailure(null, false), true, 'perangkat offline selalu dianggap gagal jaringan')
  assert.equal(isNetworkFailure({ code: '42501', message: 'permission denied' }, true), false)
  assert.equal(isNetworkFailure({ code: '40001', message: 'Failed to fetch' }, true), false)
})

test('timeout klien dianggap gagal jaringan sehingga entri dicoba ulang, bukan ditolak', () => {
  const timeout = { code: '', message: 'TimeoutError: Server terlalu lama merespons. Silakan coba lagi.' }
  assert.equal(isNetworkFailure(timeout, true), true)
  assert.equal(classifySync(timeout, true), 'retry')
  assert.equal(isNetworkFailure({ code: '57014', message: 'TimeoutError: x' }, true), false, 'timeout SQL bukan gagal jaringan')
})

test('jawaban server: sukses, coba lagi, konflik, dan ditolak', () => {
  assert.equal(classifySync(null, true), 'synced')
  assert.equal(classifySync({ code: '', message: 'Failed to fetch' }, true), 'retry')
  assert.equal(classifySync({ code: '40001' }, true), 'conflict')
  assert.equal(classifySync({ code: '42501', message: 'permission denied' }, true), 'rejected')
})

test('gangguan server dan sesi berakhir membuat entri tetap menunggu', () => {
  for (const error of [
    { message: '<html>502 Bad Gateway</html>' },
    { code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.' },
    { code: 'PGRST003', message: 'Timed out acquiring connection from connection pool.' },
    { code: '57014', message: 'canceling statement due to statement timeout' },
    { code: '40P01', message: 'deadlock detected' },
    { code: 'PGRST303', message: 'JWT expired' },
    { code: '42501', message: 'mfa_required' },
    { code: '42501', message: 'permission denied for function record_attendance' },
  ]) assert.equal(classifySync(error, true), 'retry', error.message)
  for (const error of [
    { code: '42501', message: 'Attendance requires an assigned teacher' },
    { code: '23514', message: 'Correction requires a reason of at least five characters' },
  ]) assert.equal(classifySync(error, true), 'rejected', error.message)
})

/** Server tiruan dengan aturan record_attendance: satu revisi basi menolak seluruh kiriman. */
function fakeServer(saved, failures = []) {
  const sent = []
  return {
    saved,
    sent,
    async send(batch) {
      sent.push(batch.map(change => change.id))
      const failure = failures.shift()
      if (failure) return failure
      if (batch.some(change => saved[change.id].revision !== change.revision)) return { code: '40001', message: 'Attendance was modified by another request' }
      for (const change of batch) saved[change.id] = { status: change.status, revision: change.revision + 1 }
      return null
    },
    async read(ids) { return Object.fromEntries(ids.map(id => [id, { ...saved[id] }])) },
  }
}
const mark = (id, status, revision = 0) => ({ id, status, revision, reason: '' })

test('revisi berubah karena kiriman sebelumnya: siswa yang belum tercatat tetap terkirim', async () => {
  const server = fakeServer({ a: { status: 'present', revision: 1 }, b: { status: null, revision: 0 } })
  const result = await syncEntry([mark('a', 'present'), mark('b', 'sick')], server.send, server.read)
  assert.deepEqual(result, { outcome: 'synced', changes: [] })
  assert.deepEqual(server.sent, [['a', 'b'], ['b']])
  assert.deepEqual(server.saved.b, { status: 'sick', revision: 1 })
})

test('siswa yang diubah orang lain ditinjau sendiri, tanpa menahan siswa lain', async () => {
  const server = fakeServer({ a: { status: 'excused', revision: 1 }, b: { status: null, revision: 0 } })
  const result = await syncEntry([mark('a', 'present'), mark('b', 'sick')], server.send, server.read)
  assert.deepEqual(result, { outcome: 'conflict', changes: [mark('a', 'present')] })
  assert.deepEqual(server.saved, { a: { status: 'excused', revision: 1 }, b: { status: 'sick', revision: 1 } })
})

test('entri yang seluruhnya sudah tercatat tidak dikirim ulang', async () => {
  const server = fakeServer({ a: { status: 'present', revision: 1 } })
  assert.deepEqual(await syncEntry([mark('a', 'present')], server.send, server.read), { outcome: 'duplicate', changes: [] })
  assert.equal(server.sent.length, 1)
})

test('entri yang belum pasti nasibnya tetap utuh', async () => {
  const entry = [mark('a', 'present'), mark('b', 'sick')]
  const state = () => ({ a: { status: 'present', revision: 1 }, b: { status: null, revision: 0 } })
  const offline = { code: '', message: 'TypeError: Failed to fetch' }
  const conflict = { code: '40001', message: 'Attendance was modified by another request' }

  const unread = fakeServer(state())
  assert.deepEqual(await syncEntry(entry, unread.send, async () => { throw new Error('network') }), { outcome: 'retry', changes: entry }, 'status terbaru gagal dibaca: belum tentu konflik')
  const dropped = fakeServer(state(), [conflict, offline])
  assert.deepEqual(await syncEntry(entry, dropped.send, dropped.read), { outcome: 'retry', changes: entry })
  const refused = fakeServer(state(), [conflict, conflict])
  assert.deepEqual(await syncEntry(entry, refused.send, refused.read), { outcome: 'conflict', changes: [mark('b', 'sick')] }, 'server menolak dua kali: ditinjau, tidak berputar')
})

test('simpan luring berulang untuk satu sesi menjadi satu entri dengan tanda terbaru', () => {
  const items = new Map()
  globalThis.window = { localStorage: { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: key => { items.delete(key) } } }
  try {
    const save = (sessionId, ...marks) => enqueueAttendance('guru', { sessionId, sessionLabel: sessionId, changes: marks })
    const first = save('s1', mark('a', 'present'))
    save('s2', mark('z', 'present'))
    const merged = save('s1', mark('a', 'absent'), mark('b', 'sick'))
    // ID baru: sinkronisasi yang sedang mengirim entri lama tidak boleh menghapus gabungannya.
    assert.notEqual(merged.id, first.id)
    assert.deepEqual(readQueue('guru').map(entry => [entry.sessionId, entry.changes]), [
      ['s2', [mark('z', 'present')]],
      ['s1', [mark('a', 'absent'), mark('b', 'sick')]],
    ])

    items.set('si-stir:absensi-offline:guru', JSON.stringify([{ ...merged, state: 'conflict' }]))
    save('s1', mark('c', 'present'))
    assert.deepEqual(readQueue('guru').map(entry => entry.state), ['conflict', 'pending'], 'entri yang perlu ditinjau tidak ikut terkirim')
  } finally {
    delete globalThis.window
  }
})

test('tanda yang belum disimpan bertahan saat daftar dimuat ulang', () => {
  const record = (id, status) => ({ id, session_id: 's1', student_code: id, student_name: id, status, revision: 1 })
  const chosen = status => ({ status, reason: '' })
  const draft = { a: chosen('present'), b: chosen('sick'), lain: chosen('absent') }
  assert.deepEqual(unsavedMarks([record('a', 'present'), record('b', null), record('c', 'absent')], draft), { b: chosen('sick') })
})

test('tanda untuk catatan yang diubah orang lain dilepas dan disebut, bukan menimpa', () => {
  const record = (id, status, revision, updated_by) => ({ id, session_id: 's1', student_code: id, student_name: `Data Contoh ${id}`, status, revision, updated_by })
  const chosen = (status, revision) => ({ status, reason: 'Data Contoh alasan', revision })
  const draft = { tetap: chosen('sick', 1), sendiri: chosen('absent', 1), lain: chosen('sick', 1), sama: chosen('excused', 1) }
  const reloaded = [
    record('tetap', 'present', 1, 'guru-lain'),
    record('sendiri', 'present', 2, 'guru'),
    record('lain', 'absent', 2, 'guru-lain'),
    record('sama', 'excused', 2, 'guru-lain'),
  ]
  assert.deepEqual(keepMarks(reloaded, draft, 'guru'), {
    marks: { tetap: chosen('sick', 1), sendiri: chosen('absent', 2) },
    overtaken: ['lain'],
  })
})

test('permintaan tanpa sesi dari supabase-js tidak dianggap ditolak server', async () => {
  const stored = JSON.stringify({ access_token: 'token-lama', refresh_token: 'refresh-lama', token_type: 'bearer', expires_in: 3600, expires_at: 1, user: { id: 'guru' } })
  const items = new Map([['uji-sesi', stored]])
  const authorizations = []
  const client = createClient('https://contoh.supabase.co', 'sb_publishable_data_contoh', {
    auth: {
      autoRefreshToken: false,
      storageKey: 'uji-sesi',
      storage: { getItem: key => items.get(key) ?? null, setItem: (key, value) => { items.set(key, value) }, removeItem: key => { items.delete(key) } },
    },
    global: {
      fetch: async (input, init) => {
        const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
        if (String(input).includes('/auth/v1/token')) return json({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }, 400)
        authorizations.push(new Headers(init.headers).get('Authorization') ?? '')
        return json({ code: '42501', message: 'permission denied for function record_attendance' }, 401)
      },
    },
  })
  const failure = await simpanAbsensi(client, 'sesi', changes).then(() => null, error => error)
  assert.equal(authorizations.length, 1)
  assert.doesNotMatch(authorizations[0], /token-lama/, 'perpanjangan gagal: permintaan terkirim sebagai anonim')
  assert.equal(classifySync(failure, true), 'retry')
})

test('antrean rusak atau dimanipulasi diabaikan dengan aman', () => {
  assert.deepEqual(parseQueue(null), [])
  assert.deepEqual(parseQueue('bukan json'), [])
  assert.deepEqual(parseQueue('{"a":1}'), [])
  const valid = { id: 'q1', sessionId: 's1', sessionLabel: '2026-11-25 · Data Contoh 1A', changes, queuedAt: '2026-11-25T01:00:00.000Z', state: 'pending' }
  const invalid = [{ ...valid, id: 'q2', state: 'done' }, { ...valid, id: 'q3', changes: [] }, { ...valid, id: 'q4', changes: [{ id: 1 }] }, { ...valid, id: 'q5', sessionId: ' ' }]
  assert.deepEqual(parseQueue(JSON.stringify([valid, ...invalid])), [valid])
})
