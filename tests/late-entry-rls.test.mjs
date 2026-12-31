// Absensi kelas dan jurnal susulan, serta status "tidak ikut" pada asesmen, terhadap semua migration.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { LATE_ENTRY_DAYS } from '../src/utils/late-entry.ts'
import { actAs } from './helpers/pglite-client.mjs'

const ids = {
  administrator: '71000000-0000-4000-8000-000000000001',
  teacher: '71000000-0000-4000-8000-000000000002',
  otherTeacher: '71000000-0000-4000-8000-000000000003',
  student: '71000000-0000-4000-8000-000000000004',
  principal: '71000000-0000-4000-8000-000000000005',
}
const roles = { administrator: 'administrator', student: 'student', principal: 'principal' }
const reason = 'Data Contoh internet mati'
let db
let classId
let assignmentId

const rows = async (sql, values) => (await db.query(sql, values)).rows
const as = name => actAs(db, ids[name])
// Alasan sesi tidak ikut RETURNING: kolomnya tertutup bagi peran aplikasi, jadi dibaca lewat RPC.
const lateReason = async sessionId => (await rows('select public.attendance_late_reason($1) as late_reason', [sessionId]))[0].late_reason
const insertSession = async (daysAgo, why) => {
  const [{ id }] = await rows(
    "insert into public.attendance_sessions (class_id,held_on,late_reason) values ($1,(now() at time zone 'Asia/Makassar')::date-$2::int,$3) returning id",
    [classId, daysAgo, why])
  return [{ id, late_reason: await lateReason(id) }]
}
const insertJournal = (daysAgo, why) => rows(
  "insert into public.teaching_journals (assignment_id,held_on,topic,activities,late_reason) values ($1,(now() at time zone 'Asia/Makassar')::date-$2::int,'Data Contoh','Data Contoh',$3) returning id,late_reason",
  [assignmentId, daysAgo, why])

before(async () => {
  db = await replayMigrations()
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1 where id=$2', [roles[name] ?? 'teacher', id])
  }
  // Rentang lebar agar tes tetap sah pada hari-hari pertama Januari.
  const [year] = await rows("insert into public.academic_years (name,starts_on,ends_on) values ('Data Contoh',current_date-200,current_date+200) returning id")
  classId = (await rows("insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,'Data Contoh Kelas',1,30) returning id", [year.id]))[0].id
  const [subject] = await rows("insert into public.subjects (code,name) values ('CONTOH','Data Contoh') returning id")
  const teachers = {}
  for (const name of ['teacher', 'otherTeacher']) {
    teachers[name] = (await rows('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4) returning id', [name.toUpperCase(), 'Data Contoh Guru', ids[name], ids.administrator]))[0].id
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ids.administrator])
  for (const code of ['A', 'B']) {
    const [student] = await rows('insert into public.students (code,name,created_by) values ($1,$2,$3) returning id', [code, `Data Contoh ${code}`, ids.administrator])
    if (code === 'A') await db.query('update public.students set profile_id=$1 where id=$2', [ids.student, student.id])
    await db.query('insert into public.class_enrollments (student_id,class_id) values ($1,$2)', [student.id, classId])
  }
  assignmentId = (await rows('insert into public.teacher_assignments (teacher_id,class_id,subject_id) values ($1,$2,$3) returning id', [teachers.teacher, classId, subject.id]))[0].id
})
after(() => db?.close())
beforeEach(async () => { await actAs(db, null); await db.exec('begin') })
const isolated = body => async () => { try { await body() } finally { await db.exec('rollback') } }
async function rejects(run, code, label) {
  await db.exec('savepoint tolak')
  await assert.rejects(run, { code }, label)
  await db.exec('rollback to savepoint tolak')
}

for (const [label, insert] of [['sesi absensi', insertSession], ['jurnal', insertJournal]]) {
  test(`${label} boleh disusulkan sampai batas hari dengan alasan yang tersimpan`, isolated(async () => {
    await as('teacher')
    assert.equal((await insert(LATE_ENTRY_DAYS, `  ${reason} `))[0].late_reason, reason)
    await insert(1, reason)
    // Pada harinya alasan tidak diperlukan dan tidak ikut disimpan.
    assert.equal((await insert(0, reason))[0].late_reason, '')
  }))

  test(`${label} susulan ditolak tanpa alasan, lewat batas, atau untuk besok`, isolated(async () => {
    await as('teacher')
    for (const why of ['', '    ', 'abcd', '\n\t\n\t\n\t']) await rejects(() => insert(1, why), '23514', JSON.stringify(why))
    await rejects(() => insert(LATE_ENTRY_DAYS + 1, reason), '23514', 'lewat batas')
    await rejects(() => insert(-1, reason), '23514', 'besok')
    await as('otherTeacher')
    await rejects(() => insert(1, reason), '42501', 'guru tanpa penugasan')
    await as('administrator')
    await rejects(() => insert(1, reason), '42501', 'administrator')
  }))
}

test('alasan susulan tidak bisa diubah setelah tersimpan', isolated(async () => {
  await as('teacher')
  await insertSession(1, reason)
  await insertJournal(1, reason)
  await rejects(() => db.query("update public.attendance_sessions set late_reason='Diubah nanti'"), '42501')
  await rejects(() => db.query("update public.teaching_journals set late_reason='Diubah nanti'"), '42501')
}))

test('murid membaca sesinya, tetapi tidak alasan susulannya', isolated(async () => {
  await as('teacher')
  const [{ id }] = await insertSession(1, reason)
  await as('student')
  assert.equal((await rows('select id,class_id,held_on,created_by,created_at from public.attendance_sessions where id=$1', [id])).length, 1)
  await rejects(() => rows('select late_reason from public.attendance_sessions'), '42501', 'kolom alasan')
  await rejects(() => rows('select * from public.attendance_sessions'), '42501', 'semua kolom')
  await rejects(() => rows("select id from public.attendance_sessions where late_reason like 'Data%'"), '42501', 'menebak lewat saringan')
  assert.equal(await lateReason(id), null)
}))

test('alasan susulan sesi hanya terbaca pengelola kelas, administrator, dan kepala sekolah', isolated(async () => {
  await as('teacher')
  const [{ id }] = await insertSession(1, reason)
  for (const [name, expected] of [['teacher', reason], ['administrator', reason], ['principal', reason], ['otherTeacher', null]]) {
    await as(name)
    assert.equal(await lateReason(id), expected, name)
  }
  await db.exec('reset role')
  const { rows: [anon] } = await db.query("select has_function_privilege('anon','public.attendance_late_reason(uuid)','execute') as rpc, has_function_privilege('anon','school_private.attendance_late_reason(uuid)','execute') as inti")
  assert.deepEqual(anon, { rpc: false, inti: false })
}))

async function assessment() {
  await as('teacher')
  const [{ id }] = await rows("insert into public.assessments (assignment_id,title,assessment_type,held_on,maximum_score) values ($1,'Data Contoh','formative',(now() at time zone 'Asia/Makassar')::date,100) returning id", [assignmentId])
  const [first, second] = await rows('select id from public.assessment_results where assessment_id=$1 order by student_code', [id])
  return { id, first: first.id, second: second.id }
}
const grade = (id, score, absent, why = '') => db.query('update public.assessment_results set score=$2,not_participating=$3,change_reason=$4 where id=$1', [id, score, absent, why])
const publish = id => db.query("update public.assessments set status='published' where id=$1", [id])
const graded = async id => (await rows('select graded_count from public.assessments where id=$1', [id]))[0].graded_count

test('nilai kelas terbit bila murid yang tidak ikut ditandai, bukan bila hanya kosong', isolated(async () => {
  const { id, first, second } = await assessment()
  await grade(first, 0, false)
  await rejects(() => publish(id), '23514', 'murid kedua masih kosong')
  await rejects(() => grade(second, 80, true), '23514', 'tidak ikut tidak boleh punya nilai')
  await grade(second, null, true)
  assert.equal(await graded(id), 2)
  await grade(second, null, false)
  assert.equal(await graded(id), 1)
  await grade(second, null, true)
  await publish(id)
}))

test('setelah terbit, tidak ikut bisa dikoreksi menjadi nilai dengan alasan dan tercatat', isolated(async () => {
  const { id, first, second } = await assessment()
  await grade(first, 70, false)
  await grade(second, null, true)
  await publish(id)
  await rejects(() => grade(second, 85, false), '23514', 'tanpa alasan')
  await rejects(() => grade(second, null, false, 'Data Contoh dikosongkan'), '23514', 'dikosongkan')
  await grade(second, 85, false, 'Data Contoh susulan')
  await grade(first, null, true, 'Data Contoh salah murid')
  assert.equal(await graded(id), 2)
  const history = await rows('select old_not_participating,not_participating,score::float from public.assessment_result_events where result_id=$1 order by revision', [second])
  assert.deepEqual(history, [
    { old_not_participating: false, not_participating: true, score: null },
    { old_not_participating: true, not_participating: false, score: 85 },
  ])
}))
