import test from 'node:test'
import assert from 'node:assert/strict'

test('teacher attendance API sends exact idempotency parameters', async () => {
  const { catatAbsensiGuru } = await import('../src/features/attendance/api/teacher-attendance.ts')
  let rpcCall
  const client = { async rpc(name, args) { rpcCall = [name, args]; return { data: { id: 'attendance-1' }, error: null } } }
  const result = await catatAbsensiGuru(client, 'check_out', 'request-1')
  assert.deepEqual(rpcCall, ['record_teacher_attendance', { requested_action: 'check_out', requested_id: 'request-1' }])
  assert.equal(result.id, 'attendance-1')
  await assert.rejects(catatAbsensiGuru(client, 'check_in', ' '), /ID permintaan/)
})

test('teacher correction API checks payload and forwards optimistic revision', async () => {
  const { ajukanKoreksiAbsensiGuru, tinjauKoreksiAbsensiGuru } = await import('../src/features/attendance/api/teacher-attendance.ts')
  const calls = []
  const client = { async rpc(name, args) { calls.push([name, args]); return { data: { id: 'correction-1' }, error: null } } }
  await assert.rejects(ajukanKoreksiAbsensiGuru(client, {
    request_id: 'req', attendance_on: '2026-11-20', proposed_check_in_at: null, proposed_check_out_at: null, reason: 'tidak ada',
  }), /tidak valid/)
  await ajukanKoreksiAbsensiGuru(client, {
    request_id: 'req', attendance_on: '2026-11-20', proposed_check_in_at: '2026-11-20T08:00:00+07:00', proposed_check_out_at: null, reason: 'Alasan koreksi',
  })
  await assert.rejects(tinjauKoreksiAbsensiGuru(client, 'correction-1', 3, 'rejected', ' 1234 '), /minimal 5 karakter/)
  assert.equal(calls.length, 1)
  await tinjauKoreksiAbsensiGuru(client, 'correction-1', 3, 'approved', 'Sesuai bukti')
  assert.equal(calls[0][0], 'request_teacher_attendance_correction')
  assert.equal(calls[0][1].requested_reason, 'Alasan koreksi')
  assert.deepEqual(calls[1], ['review_teacher_attendance_correction', {
    target_id: 'correction-1', expected_revision: 3, decision: 'approved', note: 'Sesuai bukti',
  }])
})

function recordingClient(rows) {
  const calls = []
  const builder = new Proxy({}, {
    get: (_, name) => name === 'then'
      ? resolve => resolve({ data: rows, error: null })
      : (...args) => { calls.push([name, ...args]); return builder },
  })
  return { calls, client: { from: table => { calls.push(['from', table]); return builder } } }
}

test('daftar koreksi memuat tanggal dan jam absensi yang dikoreksi', async () => {
  const { daftarKoreksiAbsensiGuru } = await import('../src/features/attendance/api/teacher-attendance.ts')
  const row = { id: 'k1', attendance_on: '2026-12-23', teacher_attendance: { check_in_at: '2026-12-22T23:10:00.000Z', check_out_at: null } }
  const { client, calls } = recordingClient([row])
  assert.deepEqual(await daftarKoreksiAbsensiGuru(client), { items: [row], hasMore: false })
  assert.match(calls.find(([name]) => name === 'select')[1], /,teacher_attendance\(check_in_at,check_out_at\)$/)
})

test('nama guru dibaca sekali per profil dan tanpa permintaan bila daftar kosong', async () => {
  const { namaGuruAbsensi } = await import('../src/features/attendance/api/teacher-attendance.ts')
  const { client, calls } = recordingClient([{ profile_id: 'p1', name: 'Data Contoh Guru' }])
  assert.deepEqual(await namaGuruAbsensi(client, []), {})
  assert.deepEqual(calls, [])
  assert.deepEqual(await namaGuruAbsensi(client, ['p1', 'p2', 'p1']), { p1: 'Data Contoh Guru' })
  assert.deepEqual(calls.find(([name]) => name === 'in'), ['in', 'profile_id', ['p1', 'p2']])
})

test('jam usulan dibaca sebagai WITA dan jam kosong tidak ikut diusulkan', async () => {
  const { schoolMoment } = await import('../src/features/attendance/teacher-attendance-format.ts')
  assert.equal(schoolMoment('2026-12-23', '15:00'), '2026-12-23T07:00:00.000Z')
  assert.equal(schoolMoment('2026-12-23', '00:30'), '2026-12-22T16:30:00.000Z')
  assert.equal(schoolMoment('2026-12-23', ''), null)
})

test('kiriman pertama yang dikembalikan server dibedakan dari isian yang sudah diubah', async () => {
  const { sameProposal } = await import('../src/features/attendance/teacher-attendance-format.ts')
  const sent = { attendance_on: '2026-12-23', proposed_check_in_at: null, proposed_check_out_at: '2026-12-23T07:00:00.000Z', reason: ' Data Contoh lupa ' }
  const saved = { ...sent, proposed_check_out_at: '2026-12-23T07:00:00+00:00', reason: 'Data Contoh lupa' }
  assert.equal(sameProposal(sent, saved), true)
  for (const change of [{ attendance_on: '2026-12-22' }, { proposed_check_out_at: '2026-12-23T08:00:00+00:00' }, { proposed_check_in_at: '2026-12-22T23:00:00+00:00' }, { reason: 'Data Contoh lain' }]) {
    assert.equal(sameProposal(sent, { ...saved, ...change }), false, Object.keys(change)[0])
  }
})

test('hanya penolakan pasti yang mendapat pesan penolakan; gangguan jaringan tetap boleh diulang', async () => {
  const { rejectionMessage } = await import('../src/features/attendance/teacher-attendance-format.ts')
  assert.match(rejectionMessage('check_in', { code: '23505' }), /sudah tercatat/)
  assert.match(rejectionMessage('check_out', { code: 'P0002' }), /belum absen masuk/)
  assert.match(rejectionMessage('correction', { code: '22023' }), /jam keluar/)
  assert.match(rejectionMessage('review', { code: '23514' }), /Tolak koreksi/)
  for (const action of ['check_in', 'check_out', 'correction']) {
    assert.match(rejectionMessage(action, { code: '42501', message: 'Active teacher profile required' }), /administrator/)
    assert.equal(rejectionMessage(action, { code: '42501', message: 'mfa_required' }), undefined, 'hilang setelah kode 2FA dimasukkan')
  }
  for (const error of [new TypeError('Failed to fetch'), { code: '', message: 'Failed to fetch' }, { code: '57014' }, null]) {
    assert.equal(rejectionMessage('check_in', error), undefined)
  }
})
