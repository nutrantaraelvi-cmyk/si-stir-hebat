// Koreksi absensi guru lewat fungsi API asli terhadap semua migration (PGlite).
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { ajukanKoreksiAbsensiGuru, tinjauKoreksiAbsensiGuru } from '../src/features/attendance/api/teacher-attendance.ts'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const ids = {
  administrator: '70000000-0000-4000-8000-000000000001',
  principal: '70000000-0000-4000-8000-000000000002',
  teacher: '70000000-0000-4000-8000-000000000003',
  otherTeacher: '70000000-0000-4000-8000-000000000004',
}
const roles = { ...Object.fromEntries(Object.keys(ids).map(name => [name, name])), otherTeacher: 'teacher' }
const invalid = { code: '22023' }
let db
let client
let day

const rows = async (sql, values) => (await db.query(sql, values)).rows
const as = name => actAs(db, ids[name])
const wita = time => new Date(`${day}T${time}:00+08:00`).toISOString()

before(async () => {
  db = await replayMigrations()
  client = createPgliteClient(db)
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [roles[name], `Data Contoh ${name}`, id])
  }
  for (const name of ['teacher', 'otherTeacher']) {
    await db.query('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4)', [name.toUpperCase(), `Data Contoh Guru ${name}`, ids[name], ids.administrator])
  }
  day = (await rows("select ((now() at time zone 'Asia/Makassar')::date - 1)::text as day"))[0].day
})
after(() => db?.close())
beforeEach(async () => {
  await actAs(db, null)
  await db.exec('begin')
})
// Setiap tes dibatalkan agar jam tercatat tidak terbawa ke tes berikutnya.
const isolated = body => async () => {
  try { await body() } finally { await db.exec('rollback') }
}

async function recorded(checkIn, checkOut = null) {
  // Pemicu audit mengisi pelaku dari auth.uid(); guru sendiri tidak punya hak INSERT langsung.
  await as('teacher')
  await db.exec('reset role')
  await db.query('insert into public.teacher_attendance (teacher_profile_id,attendance_on,check_in_at,check_out_at,check_in_request_id) values ($1,$2,$3,$4,gen_random_uuid())',
    [ids.teacher, day, wita(checkIn), checkOut && wita(checkOut)])
  await as('teacher')
}
const propose = (checkIn, checkOut) => ajukanKoreksiAbsensiGuru(client, {
  request_id: crypto.randomUUID(), attendance_on: day, reason: 'Data Contoh lupa mencatat jam',
  proposed_check_in_at: checkIn && wita(checkIn), proposed_check_out_at: checkOut && wita(checkOut),
})
async function approve(correction) {
  await as('principal')
  await tinjauKoreksiAbsensiGuru(client, correction.id, correction.revision, 'approved')
}
async function stored() {
  await as('teacher')
  const [row] = await rows('select check_in_at,check_out_at from public.teacher_attendance')
  return [row.check_in_at, row.check_out_at].map(value => value && new Date(value).toISOString())
}

test('guru yang lupa absen keluar cukup mengusulkan jam keluar', isolated(async () => {
  await recorded('07:10')
  const correction = await propose(null, '15:00')
  assert.equal(correction.proposed_check_in_at, null)
  await approve(correction)
  assert.deepEqual(await stored(), [wita('07:10'), wita('15:00')])
}))

test('dua koreksi untuk hari yang sama tidak saling menimpa', isolated(async () => {
  await recorded('08:30')
  const checkIn = await propose('07:00', null)
  const checkOut = await propose(null, '15:00')
  await approve(checkIn)
  await approve(checkOut)
  assert.deepEqual(await stored(), [wita('07:00'), wita('15:00')])
}))

for (const [name, checkIn, checkOut] of [
  ['jam keluar sebelum jam masuk tercatat', null, '07:00'],
  ['jam masuk setelah jam keluar tercatat', '16:00', null],
  ['jam keluar sebelum jam masuk usulan', '10:00', '09:00'],
]) {
  test(`usulan yang tidak mungkin disetujui ditolak saat diajukan: ${name}`, isolated(async () => {
    await recorded('07:10', '15:00')
    await assert.rejects(propose(checkIn, checkOut), invalid)
  }))
}

test('koreksi ditolak untuk hari yang salah, absensi guru lain, dan peran lain', isolated(async () => {
  await recorded('07:10')
  const shift = async days => (await rows('select ($1::date + $2::int)::text as day', [day, days]))[0].day
  const [before, tomorrow] = [await shift(-1), await shift(2)]
  for (const [name, on, checkOutDay, code] of [
    ['teacher', tomorrow, tomorrow, '22023'],
    ['teacher', day, before, '22023'],
    ['otherTeacher', day, day, 'P0002'],
    ['principal', day, day, '42501'],
    ['administrator', day, day, '42501'],
  ]) {
    await as(name)
    await db.exec('savepoint tolak')
    await assert.rejects(ajukanKoreksiAbsensiGuru(client, {
      request_id: crypto.randomUUID(), attendance_on: on, reason: 'Data Contoh lupa mencatat jam',
      proposed_check_in_at: null, proposed_check_out_at: `${checkOutDay}T15:00:00+08:00`,
    }), { code }, `${name} ${on} ${checkOutDay}`)
    await db.exec('rollback to savepoint tolak')
  }
}))

test('guru yang lupa absen masuk mengajukan koreksi; catatan baru dibuat saat disetujui', isolated(async () => {
  await as('teacher')
  const correction = await propose('07:10', '15:00')
  assert.equal(correction.attendance_id, null)
  assert.deepEqual(await rows('select 1 from public.teacher_attendance'), [])
  await approve(correction)
  assert.deepEqual(await stored(), [wita('07:10'), wita('15:00')])
  const events = await rows('select event_type,actor_profile_id from public.teacher_attendance_events order by event_type')
  assert.deepEqual(events, [
    { event_type: 'corrected', actor_profile_id: ids.principal },
    { event_type: 'correction_approved', actor_profile_id: ids.principal },
    { event_type: 'correction_submitted', actor_profile_id: ids.teacher },
  ])
}))

test('koreksi untuk hari tanpa catatan yang ditolak tidak meninggalkan catatan', isolated(async () => {
  await as('teacher')
  const correction = await propose('07:10', null)
  await as('principal')
  await tinjauKoreksiAbsensiGuru(client, correction.id, correction.revision, 'rejected', 'Data Contoh jam tidak cocok')
  assert.deepEqual(await rows('select 1 from public.teacher_attendance'), [])
}))

test('menolak koreksi wajib menyertakan alasan, menyetujui tidak', isolated(async () => {
  await as('teacher')
  const correction = await propose('07:10', null)
  const review = (decision, note) => rows('select status,review_note from public.review_teacher_attendance_correction($1,$2,$3,$4)', [correction.id, correction.revision, decision, note])
  await as('principal')
  for (const note of [null, '', '1234', '  1234  ', '\n\t1234\n\t', '         ']) {
    await db.exec('savepoint tolak')
    await assert.rejects(review('rejected', note), invalid, JSON.stringify(note))
    await db.exec('rollback to savepoint tolak')
  }
  await db.exec('savepoint tolak')
  assert.deepEqual(await review('rejected', ' 12345 '), [{ status: 'rejected', review_note: '12345' }])
  await db.exec('rollback to savepoint tolak')
  assert.deepEqual(await review('approved', ''), [{ status: 'approved', review_note: '' }])
}))

test('dua koreksi untuk hari tanpa catatan dan absen yang menyusul menghasilkan satu catatan', isolated(async () => {
  await as('teacher')
  const first = await propose('07:10', null)
  const second = await propose('07:00', '15:00')
  await approve(first)
  await approve(second)
  assert.deepEqual(await stored(), [wita('07:00'), wita('15:00')])
}))

test('absen masuk tetap bisa dicatat sesudah mengajukan koreksi untuk hari ini', isolated(async () => {
  await as('teacher')
  const [{ today }] = await rows("select (now() at time zone 'Asia/Makassar')::date::text as today")
  const early = `${today}T00:00:00+08:00`
  const correction = await ajukanKoreksiAbsensiGuru(client, {
    request_id: crypto.randomUUID(), attendance_on: today, reason: 'Data Contoh sinyal hilang',
    proposed_check_in_at: early, proposed_check_out_at: null,
  })
  await rows("select * from public.record_teacher_attendance('check_in',gen_random_uuid())")
  await approve(correction)
  assert.deepEqual(await stored(), [new Date(early).toISOString(), null])
}))

// daftarKoreksiAbsensiGuru menyematkan teacher_attendance(...); PostgREST menolak (PGRST201)
// bila ada lebih dari satu relasi. Nama guru dibaca terpisah dari tabel teachers.
test('peninjau dapat membaca tanggal, jam tercatat, dan nama guru; guru lain tidak', isolated(async () => {
  await recorded('07:10')
  await propose(null, '15:00')
  const read = () => rows(`select a.attendance_on::text as day, t.name
    from public.teacher_attendance_corrections c
    join public.teacher_attendance a on a.id=c.attendance_id
    left join public.teachers t on t.profile_id=c.requester_profile_id`)
  for (const name of ['principal', 'administrator', 'teacher']) {
    await as(name)
    assert.deepEqual(await read(), [{ day, name: 'Data Contoh Guru teacher' }], name)
  }
  await as('otherTeacher')
  assert.deepEqual(await read(), [])
  await actAs(db, null)
  assert.equal((await rows("select 1 from pg_constraint where contype='f' and conrelid='public.teacher_attendance_corrections'::regclass and confrelid='public.teacher_attendance'::regclass")).length, 1)
}))
