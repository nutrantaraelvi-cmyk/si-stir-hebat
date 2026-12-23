import test from 'node:test'
import assert from 'node:assert/strict'

test('notification page rejects invalid values', async () => {
  const { validateNotificationPage } = await import('../src/features/notifications/api/index.ts')
  assert.throws(() => validateNotificationPage(-1))
  assert.throws(() => validateNotificationPage(1.5))
  validateNotificationPage(0)
})

test('unread count comes from the server RPC and rejects malformed totals', async () => {
  const { hitungNotifikasiBelumDibaca } = await import('../src/features/notifications/api/index.ts')
  const calls = []
  const client = value => ({ rpc: async name => { calls.push(name); return value } })
  assert.equal(await hitungNotifikasiBelumDibaca(client({ data: 30, error: null })), 30)
  assert.deepEqual(calls, ['count_unread_notifications'])
  await assert.rejects(hitungNotifikasiBelumDibaca(client({ data: -1, error: null })))
  await assert.rejects(hitungNotifikasiBelumDibaca(client({ data: null, error: { message: 'gagal' } })))
})

test('notification links only target validated references', async () => {
  const { tautanNotifikasi } = await import('../src/features/notifications/api/index.ts')
  const id = '73000000-0000-4000-8000-000000000001'
  assert.deepEqual(tautanNotifikasi({ category: 'assessment', reference_type: 'assessment', reference_id: id, recipient_profile_id: 'x' }), { to: `/asesmen?asesmen=${id}`, label: 'Lihat asesmen' })
  assert.equal(tautanNotifikasi({ category: 'assessment', reference_type: 'assessment', reference_id: '../akun', recipient_profile_id: 'x' }), null)
  assert.deepEqual(tautanNotifikasi({ category: 'habit', reference_type: 'habit_record', reference_id: id, recipient_profile_id: 'x' }), { to: '/kebiasaan', label: 'Buka 7 Kebiasaan' })
  assert.equal(tautanNotifikasi({ category: 'announcement', reference_type: 'announcement', reference_id: id, recipient_profile_id: 'x' }), null)
  assert.equal(tautanNotifikasi({ category: 'account', reference_type: 'account', reference_id: 'x', recipient_profile_id: 'x' }), null)
  assert.equal(tautanNotifikasi({ category: 'account', reference_type: 'account', reference_id: id, recipient_profile_id: 'x' }).label, 'Verifikasi pendaftar')
  assert.deepEqual(tautanNotifikasi({ category: 'account', reference_type: 'student_data_change', reference_id: id, recipient_profile_id: 'x' }), { to: '/perubahan-data', label: 'Buka perubahan data' })
  assert.equal(tautanNotifikasi({ category: 'account', reference_type: 'student_data_change', reference_id: '../audit', recipient_profile_id: 'x' }), null)
})

test('reminder links follow the event key and keep validating references', async () => {
  const { tautanNotifikasi } = await import('../src/features/notifications/api/index.ts')
  const id = '73000000-0000-4000-8000-000000000002'
  const base = { recipient_profile_id: 'x', reference_id: id }
  assert.deepEqual(tautanNotifikasi({ ...base, category: 'attendance', reference_type: 'school_class', event_key: `reminder:attendance:${id}:2027-01-11` }), { to: '/absensi', label: 'Buka absensi' })
  assert.deepEqual(tautanNotifikasi({ ...base, category: 'learning', reference_type: 'class_material', event_key: `reminder:task_due:${id}:2027-01-11` }), { to: '/tugas', label: 'Buka tugas' })
  assert.deepEqual(tautanNotifikasi({ ...base, category: 'absence_report', reference_type: 'absence_report', event_key: 'reminder:review:absence_report:2027-01-11' }), { to: '/laporan-ketidakhadiran', label: 'Tinjau laporan ketidakhadiran' })
  assert.deepEqual(tautanNotifikasi({ ...base, category: 'teacher_attendance', reference_type: 'teacher_attendance_correction', event_key: 'reminder:review:teacher_attendance_correction:2027-01-11' }), { to: '/absensi-guru', label: 'Tinjau koreksi absensi' })
  assert.deepEqual(tautanNotifikasi({ ...base, category: 'habit', reference_type: 'student', event_key: 'reminder:habit:2027-01-11' }), { to: '/kebiasaan', label: 'Buka 7 Kebiasaan' })
  assert.equal(tautanNotifikasi({ ...base, category: 'learning', reference_type: 'class_material', event_key: `class_material:${id}:published` }), null, 'materi/tugas baru tetap tanpa tautan')
  assert.equal(tautanNotifikasi({ ...base, reference_id: '../akun', category: 'attendance', reference_type: 'school_class', event_key: 'reminder:attendance:x:2027-01-11' }), null)
})
