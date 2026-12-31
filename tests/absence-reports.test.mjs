import test from 'node:test'
import assert from 'node:assert/strict'

test('guardian absence report validates date and reason without finalizing attendance', async () => {
  const { validateAbsenceReport } = await import('../src/features/parents/api/absence-reports.ts')
  assert.equal(validateAbsenceReport('2026-11-18', 'Demam', '2026-11-18'), '')
  assert.match(validateAbsenceReport('2026-11-19', 'Demam', '2026-11-18'), /mendatang/)
  assert.match(validateAbsenceReport('2026-11-18', ' ', '2026-11-18'), /wajib/)
  assert.match(validateAbsenceReport('2026-11-18', 'x'.repeat(1001), '2026-11-18'), /1.000/)
})

function fakeClient(calls) {
  const row = { id: 'r1', absence_kind: 'sick' }
  const builder = {
    insert(payload) { calls.push(['insert', payload]); return builder },
    select() { return builder },
    single: async () => ({ data: row, error: null }),
  }
  return {
    from(table) { calls.push(['from', table]); return builder },
    rpc: async (name, args) => { calls.push(['rpc', name, args]); return { data: row, error: null } },
  }
}

test('guardian absence report sends the chosen kind and never offers Alpa', async () => {
  const { absenceKindLabels, kirimLaporanKetidakhadiran } = await import('../src/features/parents/api/absence-reports.ts')
  assert.deepEqual(Object.keys(absenceKindLabels), ['sick', 'excused'])
  assert.deepEqual(Object.values(absenceKindLabels), ['Sakit', 'Izin'])
  const calls = []
  await kirimLaporanKetidakhadiran(fakeClient(calls), { request_id: 'q1', student_id: 's1', report_date: '2026-11-18', reason: ' Demam ', absence_kind: 'sick' }, '2026-11-18')
  assert.deepEqual(calls.find(call => call[0] === 'insert')[1], { request_id: 'q1', student_id: 's1', report_date: '2026-11-18', reason: 'Demam', absence_kind: 'sick' })
  await assert.rejects(kirimLaporanKetidakhadiran(fakeClient([]), { request_id: 'q2', student_id: 's1', report_date: '2026-11-18', reason: 'Demam', absence_kind: 'absent' }, '2026-11-18'), /Sakit atau Izin/)
})

test('teacher review passes an optional kind override to the server', async () => {
  const { reviewLaporanKetidakhadiran } = await import('../src/features/parents/api/absence-reports.ts')
  const calls = []
  await reviewLaporanKetidakhadiran(fakeClient(calls), 'r1', 0, 'confirmed', ' Surat dokter ', 'excused')
  assert.deepEqual(calls.at(-1), ['rpc', 'review_guardian_absence_report', { target_id: 'r1', expected_revision: 0, decision: 'confirmed', note: 'Surat dokter', absence_kind: 'excused' }])
  await reviewLaporanKetidakhadiran(fakeClient(calls), 'r1', 0, 'rejected', 'Tidak sesuai')
  assert.deepEqual(calls.at(-1)[2], { target_id: 'r1', expected_revision: 0, decision: 'rejected', note: 'Tidak sesuai' })
  await assert.rejects(reviewLaporanKetidakhadiran(fakeClient([]), 'r1', 0, 'confirmed', 'Catatan', 'absent'), /Sakit atau Izin/)
})
