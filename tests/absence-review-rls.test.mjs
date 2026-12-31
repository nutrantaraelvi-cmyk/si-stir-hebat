// Konfirmasi laporan ketidakhadiran wali terhadap semua migration (PGlite).
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const ids = {
  administrator: '60000000-0000-4000-8000-000000000001',
  teacher: '60000000-0000-4000-8000-000000000002',
  otherTeacher: '60000000-0000-4000-8000-000000000003',
  parent: '60000000-0000-4000-8000-000000000004',
}
const roles = { administrator: 'administrator', teacher: 'teacher', otherTeacher: 'teacher', parent: 'parent' }
let db
let client
let school

const one = async (sql, values) => (await db.query(sql, values)).rows[0]
const as = name => actAs(db, ids[name])

before(async () => {
  db = await replayMigrations()
  client = createPgliteClient(db)
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [roles[name], `Data Contoh ${name}`, id])
  }
  const today = (await one("select (now() at time zone 'Asia/Makassar')::date::text as day")).day
  const year = (await one("insert into public.academic_years (name,starts_on,ends_on,is_active) values ('Data Contoh',$1::date-100,$1::date+100,true) returning id", [today])).id
  const addClass = async name => (await one('insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,$2,1,30) returning id', [year, name])).id
  const addSubject = async code => (await one('insert into public.subjects (code,name) values ($1,$2) returning id', [code, `Data Contoh ${code}`])).id
  const addTeacher = async (code, profile) => (await one('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4) returning id', [code, `Data Contoh ${code}`, ids[profile], ids.administrator])).id
  school = {
    today,
    classA: await addClass('Data Contoh 1A'),
    classB: await addClass('Data Contoh 1B'),
    subjects: [await addSubject('MTK'), await addSubject('BIN')],
    teacher: await addTeacher('G1', 'teacher'),
    otherTeacher: await addTeacher('G2', 'otherTeacher'),
  }
})
after(() => db?.close())
beforeEach(async () => {
  await actAs(db, null)
  await db.exec('begin')
})
// Setiap tes dibatalkan agar data absensi tidak terbawa ke tes berikutnya.
const isolated = body => async () => {
  try { await body() } finally { await db.exec('rollback') }
}

async function assign(teacher, classId, subjects = school.subjects) {
  await as('administrator')
  for (const subject of subjects) await db.query('insert into public.teacher_assignments (teacher_id,class_id,subject_id) values ($1,$2,$3)', [teacher, classId, subject])
}
async function enrol(student, classId) {
  await as('administrator')
  return (await one('insert into public.class_enrollments (student_id,class_id) values ($1,$2) returning id', [student, classId])).id
}
async function openSession(classId) {
  await as('teacher')
  return (await one('insert into public.attendance_sessions (class_id,held_on) values ($1,$2) returning id', [classId, school.today])).id
}
async function reportedStudent() {
  await actAs(db, null)
  const student = (await one("insert into public.students (code,name,created_by) values ('S1','Data Contoh Murid',$1) returning id", [ids.administrator])).id
  await db.query('insert into public.parent_student_relationships (parent_profile_id,student_id,verified_by) values ($1,$2,$3)', [ids.parent, student, ids.administrator])
  return student
}
async function report(student) {
  await as('parent')
  return one("insert into public.guardian_absence_reports (request_id,student_id,report_date,reason,absence_kind) values (gen_random_uuid(),$1,$2,'Data Contoh demam','sick') returning id,revision", [student, school.today])
}
const confirm = ({ id, revision }) => client.rpc('review_guardian_absence_report', { target_id: id, expected_revision: revision, decision: 'confirmed', note: 'Data Contoh dikonfirmasi', absence_kind: null })

test('guru dengan dua mapel di satu kelas mengonfirmasi laporan satu kali', isolated(async () => {
  const student = await reportedStudent()
  await assign(school.teacher, school.classA)
  await enrol(student, school.classA)
  const session = await openSession(school.classA)
  const pending = await report(student)

  await as('teacher')
  const { data, error } = await confirm(pending)
  assert.equal(error, null)
  assert.deepEqual([data.status, data.absence_kind], ['confirmed', 'sick'])
  const record = await one('select id,status,revision from public.attendance_records where session_id=$1 and student_id=$2', [session, student])
  assert.deepEqual([record.status, record.revision], ['sick', 1])
  await actAs(db, null)
  assert.equal((await one('select count(*)::int as n from public.attendance_changes where record_id=$1', [record.id])).n, 1)
}))

test('guru tanpa penugasan aktif di kelas murid tetap ditolak', isolated(async () => {
  const student = await reportedStudent()
  await assign(school.teacher, school.classA)
  await assign(school.otherTeacher, school.classB)
  await enrol(student, school.classA)
  await openSession(school.classA)
  const pending = await report(student)

  await as('otherTeacher')
  await db.exec('savepoint tolak')
  assert.equal((await confirm(pending)).error?.code, '42501', 'guru kelas lain')
  await db.exec('rollback to savepoint tolak')
  await as('administrator')
  await db.query('update public.teacher_assignments set is_active=false where teacher_id=$1', [school.teacher])
  await as('teacher')
  assert.equal((await confirm(pending)).error?.code, '42501', 'penugasan dinonaktifkan')
}))

test('wali dan administrator tidak dapat memutuskan laporan', isolated(async () => {
  const student = await reportedStudent()
  await assign(school.teacher, school.classA)
  await enrol(student, school.classA)
  await openSession(school.classA)
  const pending = await report(student)
  for (const name of ['parent', 'administrator']) {
    await as(name)
    await db.exec('savepoint tolak')
    assert.equal((await confirm(pending)).error?.code, '42501', name)
    await db.exec('rollback to savepoint tolak')
  }
}))

test('dua catatan absensi pada tanggal yang sama tetap dianggap ambigu', isolated(async () => {
  const student = await reportedStudent()
  await assign(school.teacher, school.classA)
  await assign(school.teacher, school.classB)
  const first = await enrol(student, school.classA)
  await openSession(school.classA)
  await as('administrator')
  await db.query('update public.class_enrollments set is_active=false where id=$1', [first])
  await enrol(student, school.classB)
  await openSession(school.classB)
  const pending = await report(student)

  await as('teacher')
  assert.equal((await confirm(pending)).error?.code, '55000')
}))
