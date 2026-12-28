// Kalender dan pengaturan sekolah lewat fungsi API asli terhadap semua migration (PGlite).
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { hapusAgenda, simpanAgenda } from '../src/features/school-settings/calendar-api.ts'
import { simpanJenisDokumen, simpanKkm, simpanMasaSimpan, simpanStatusAbsensi } from '../src/features/school-settings/settings-api.ts'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const ids = {
  administrator: '71000000-0000-4000-8000-000000000001',
  secondAdministrator: '71000000-0000-4000-8000-000000000002',
  principal: '71000000-0000-4000-8000-000000000003',
  teacher: '71000000-0000-4000-8000-000000000004',
  student: '71000000-0000-4000-8000-000000000005',
  parent: '71000000-0000-4000-8000-000000000006',
}
const others = ['principal', 'teacher', 'student', 'parent']
const agenda = { eventDate: '2027-01-29', endDate: '2027-02-02', kind: 'kegiatan', title: ' Data Contoh kemah ', description: '' }
let db
let client

const as = name => actAs(db, ids[name])
const rows = async (sql, values) => (await db.query(sql, values)).rows
// Galat SQL membatalkan transaksi; savepoint menjaga pemeriksaan berikutnya tetap berjalan.
async function denied(action, code = 'forbidden') {
  await db.exec('savepoint percobaan')
  await assert.rejects(action, error => error.code === code)
  await db.exec('rollback to savepoint percobaan')
}

before(async () => {
  db = await replayMigrations()
  client = createPgliteClient(db)
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [name === 'secondAdministrator' ? 'administrator' : name, `Data Contoh ${name}`, id])
  }
})
after(() => db?.close())
beforeEach(async () => {
  await actAs(db, null)
  await db.exec('begin')
})
const isolated = body => async () => {
  try { await body() } finally { await db.exec('rollback') }
}

test('kalender: administrator lain dapat memperbaiki dan menghapus agenda', isolated(async () => {
  await as('administrator')
  await simpanAgenda(client, null, agenda)
  const [created] = await rows('select id, title, end_date::text from public.school_calendar_events')
  assert.equal(created.title, 'Data Contoh kemah')
  assert.equal(created.end_date, '2027-02-02')

  await as('secondAdministrator')
  await simpanAgenda(client, created.id, { ...agenda, endDate: '', title: 'Data Contoh kemah pramuka' })
  const [changed] = await rows('select title, end_date from public.school_calendar_events')
  assert.deepEqual(changed, { title: 'Data Contoh kemah pramuka', end_date: null })

  await hapusAgenda(client, created.id)
  assert.equal((await rows('select id from public.school_calendar_events')).length, 0)
  await denied(() => hapusAgenda(client, created.id), 'conflict')
}))

test('kalender: peran lain membaca tetapi tidak menambah, mengubah, atau menghapus', isolated(async () => {
  await as('administrator')
  await simpanAgenda(client, null, agenda)
  const [{ id }] = await rows('select id from public.school_calendar_events')
  for (const role of others) {
    await as(role)
    assert.equal((await rows('select id from public.school_calendar_events')).length, 1, role)
    await denied(() => simpanAgenda(client, null, agenda))
    await denied(() => simpanAgenda(client, id, { ...agenda, title: 'Diubah' }), 'not_found')
    await denied(() => hapusAgenda(client, id))
  }
  await as('administrator')
  assert.equal((await rows('select title from public.school_calendar_events'))[0].title, 'Data Contoh kemah')
}))

test('status absensi guru: administrator menambah, mengganti nama, dan menonaktifkan', isolated(async () => {
  await as('administrator')
  await simpanStatusAbsensi(client, null, { name: 'Cuti bersama', category: '', isActive: true })
  await simpanStatusAbsensi(client, 'cuti_bersama', { name: 'Cuti', category: '', isActive: false })
  assert.deepEqual(await rows("select code,label,is_active from public.teacher_attendance_status_types where code='cuti_bersama'"),
    [{ code: 'cuti_bersama', label: 'Cuti', is_active: false }])
  await denied(() => simpanStatusAbsensi(client, null, { name: 'Cuti Bersama', category: '', isActive: true }), 'conflict')
  for (const role of others) {
    await as(role)
    await denied(() => simpanStatusAbsensi(client, 'present', { name: 'Diubah', category: '', isActive: true }), 'not_found')
  }
}))

test('jenis dokumen guru: administrator mengubah, nama kembar dan peran lain ditolak', isolated(async () => {
  await as('administrator')
  for (const name of ['Prota', 'Promes']) await simpanJenisDokumen(client, null, { name, category: 'perencanaan', isActive: true })
  const [{ id }] = await rows("select id from public.teacher_document_types where name='Prota'")
  await simpanJenisDokumen(client, id, { name: 'Program tahunan', category: 'administrasi', isActive: false })
  assert.deepEqual(await rows('select name,category,is_active from public.teacher_document_types where id=$1', [id]),
    [{ name: 'Program tahunan', category: 'administrasi', is_active: false }])
  await denied(() => simpanJenisDokumen(client, id, { name: 'promes', category: 'perencanaan', isActive: true }), 'conflict')
  for (const role of others) {
    await as(role)
    await denied(() => simpanJenisDokumen(client, id, { name: 'Diubah', category: 'lainnya', isActive: true }), 'not_found')
  }
}))

test('KKM dan masa simpan: administrator menyimpan, peran lain tidak mengubah apa pun', isolated(async () => {
  await as('administrator')
  await simpanKkm(client, 72.5)
  await simpanMasaSimpan(client, 'attendance', { years: 6, unit: 'calendar_years', action: 'archive' })
  for (const role of others) {
    await as(role)
    await denied(() => simpanKkm(client, 10), 'not_found')
    await denied(() => simpanMasaSimpan(client, 'attendance', { years: 1, unit: 'academic_years', action: 'delete' }), 'not_found')
  }
  await as('administrator')
  assert.equal(Number((await rows('select kkm from public.grading_settings'))[0].kkm), 72.5)
  assert.deepEqual(await rows("select retention_years,retention_unit,action from public.retention_policies where category='attendance'"),
    [{ retention_years: 6, retention_unit: 'calendar_years', action: 'archive' }])
}))
