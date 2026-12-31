// Membuka Pesan dan daftar sesi absensi tidak boleh makin berat karena data milik orang lain,
// dan baris yang terlihat harus tetap sama dengan aturan aksesnya.
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { buatSesiAbsensi } from '../src/features/attendance/api/student-attendance.ts'
import { kirimPesan } from '../src/features/komunikasi/api/index.ts'
import { allowedFor, readAs } from './helpers/access-cost.mjs'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const id = n => `73000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const people = {
  administrator: id(1), principal: id(2), teacherA: id(3), teacherB: id(4),
  studentA: id(5), studentB: id(6), parentA: id(7), parentB: id(8), pending: id(9),
}
const roleOf = name => name.replace(/[AB]$/, '')
const OWN = 5 // pesan keluarga A
const OTHERS = 60 // pesan keluarga B dan jumlah hari absensi per kelas
const MESSAGES = 'select id from public.communication_messages'
const SESSIONS = 'select id from public.attendance_sessions'
const MESSAGE_RULE = 'school_private.can_communicate(t.assignment_id,t.student_id,t.parent_profile_id)'
const SESSION_RULE = 'school_private.can_read_attendance_session(t.id)'

let db
let school
const one = async (sql, values) => (await db.query(sql, values)).rows[0].id

async function seedClass(letter, year, subject, messages) {
  const teacher = people[`teacher${letter}`], parent = people[`parent${letter}`]
  const classId = await one('insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,$2,1,30) returning id', [year, `Data Contoh ${letter}`])
  const teacherId = await one('insert into public.teachers (code,name,profile_id) values ($1,$2,$3) returning id', [`G${letter}`, `Data Contoh Guru ${letter}`, teacher])
  const studentId = await one('insert into public.students (code,name,profile_id) values ($1,$2,$3) returning id', [`S${letter}`, `Data Contoh Murid ${letter}`, people[`student${letter}`]])
  const enrollmentId = await one('insert into public.class_enrollments (student_id,class_id) values ($1,$2) returning id', [studentId, classId])
  const assignmentId = await one('insert into public.teacher_assignments (teacher_id,class_id,subject_id) values ($1,$2,$3) returning id', [teacherId, classId, subject])
  await db.query('insert into public.parent_student_relationships (parent_profile_id,student_id,verified_by) values ($1,$2,$3)', [parent, studentId, people.administrator])
  // Riwayat lama tidak bisa dibuat lewat aplikasi (sesi hanya untuk hari ini), jadi trigger dilewati.
  await db.exec('set session_replication_role = replica')
  await db.query(`insert into public.communication_messages (assignment_id,student_id,parent_profile_id,body,author_id)
    select $1,$2,$3,'Data Contoh',$3 from generate_series(1,$4::int)`, [assignmentId, studentId, parent, messages])
  await db.query(`with s as (insert into public.attendance_sessions (class_id,held_on,created_by)
      select $1,current_date-n,$2 from generate_series(2,$3::int+1) n returning id)
    insert into public.attendance_records (session_id,enrollment_id,student_id,student_code,student_name)
      select s.id,$4,$5,$6,'Data Contoh' from s`, [classId, teacher, OTHERS, enrollmentId, studentId, `S${letter}`])
  await db.exec('set session_replication_role = origin')
  return { classId, teacherId, studentId, assignmentId }
}

before(async () => {
  db = await replayMigrations()
  for (const [name, profile] of Object.entries(people)) {
    await db.query('insert into auth.users (id) values ($1)', [profile])
    await db.query('update public.profiles set role=$1 where id=$2', [roleOf(name), profile])
  }
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [people.administrator])
  const year = await one("insert into public.academic_years (name,starts_on,ends_on) values ('Data Contoh',current_date-400,current_date+100) returning id")
  const subject = await one("insert into public.subjects (code,name) values ('CONTOH','Data Contoh') returning id")
  school = { A: await seedClass('A', year, subject, OWN), B: await seedClass('B', year, subject, OTHERS) }
  await db.exec('analyze')
  await actAs(db, null)
})
after(() => db?.close())

const isolated = body => async () => {
  await actAs(db, null)
  await db.exec('begin')
  try { await body() } finally { await db.exec('rollback') }
}

for (const name of ['parentA', 'teacherA', 'studentA', 'administrator', 'pending']) {
  test(`${name}: membuka Pesan tidak memeriksa pesan milik orang lain satu per satu`, isolated(async () => {
    const { ids, calls } = await readAs(db, people[name], MESSAGES)
    assert.ok(calls <= ids.length + 10, `${calls} pemeriksaan untuk ${ids.length} pesan yang terlihat`)
  }))

  test(`${name}: daftar sesi absensi tidak memeriksa setiap sesi satu per satu`, isolated(async () => {
    const { calls } = await readAs(db, people[name], SESSIONS)
    assert.ok(calls <= 10, `${calls} pemeriksaan untuk ${OTHERS * 2} sesi`)
  }))
}

test('data contoh memang membedakan akun', isolated(async () => {
  const seen = async (name, sql) => (await readAs(db, people[name], sql)).ids.length
  assert.deepEqual([await seen('parentA', MESSAGES), await seen('teacherB', MESSAGES), await seen('principal', MESSAGES)], [OWN, OTHERS, 0])
  assert.deepEqual([await seen('studentA', SESSIONS), await seen('teacherA', SESSIONS), await seen('principal', SESSIONS), await seen('parentA', SESSIONS)], [OTHERS, OTHERS, OTHERS * 2, 0])
}))

// Perubahan yang mencabut atau menggeser hak keluarga dan kelas A.
const states = [
  ['keadaan biasa'],
  ['relasi wali dicabut', 'delete from public.parent_student_relationships where student_id=$1', 'studentId'],
  ['penugasan guru dinonaktifkan', 'update public.teacher_assignments set is_active=false where id=$1', 'assignmentId'],
  ['guru dinonaktifkan', 'update public.teachers set is_active=false where id=$1', 'teacherId'],
  ['akun guru dilepas', 'update public.teachers set profile_id=null where id=$1', 'teacherId'],
  ['murid dinonaktifkan', 'update public.students set is_active=false where id=$1', 'studentId'],
  ['akun murid dilepas', 'update public.students set profile_id=null where id=$1', 'studentId'],
  ['kelas dinonaktifkan', 'update public.school_classes set is_active=false where id=$1', 'classId'],
  ['keanggotaan kelas dinonaktifkan', 'update public.class_enrollments set is_active=false where student_id=$1', 'studentId'],
  ['peran wali dan murid dicabut', "update public.profiles set role='pending' where role in ('parent','student') and $1::uuid is not null", 'studentId'],
  ['guru pindah peran menjadi wali', "update public.profiles set role='parent' where role='teacher' and $1::uuid is not null", 'teacherId'],
]
for (const [state, change, key] of states) {
  test(`baris yang terlihat sama dengan aturan akses: ${state}`, isolated(async () => {
    if (change) {
      await db.exec('set local session_replication_role = replica')
      await db.query(change, [school.A[key]])
      await db.exec('set local session_replication_role = origin')
    }
    for (const [name, profile] of Object.entries(people)) {
      assert.deepEqual((await readAs(db, profile, MESSAGES)).ids, await allowedFor(db, profile, 'communication_messages', MESSAGE_RULE), `pesan: ${name}`)
      assert.deepEqual((await readAs(db, profile, SESSIONS)).ids, await allowedFor(db, profile, 'attendance_sessions', SESSION_RULE), `sesi: ${name}`)
    }
  }))
}

// Aplikasi meminta id baris baru kembali (INSERT ... RETURNING id), sehingga policy baca
// ikut diperiksa untuk baris yang belum terlihat oleh fungsi yang membaca ulang tabelnya.
test('guru dapat membuka sesi absensi hari ini dan wali dapat mengirim pesan', isolated(async () => {
  const client = createPgliteClient(db)
  const { rows: [{ today }] } = await db.query("select (now() at time zone 'Asia/Makassar')::date::text as today")
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [people.teacherA])
  await db.exec('set local role authenticated')
  assert.match(await buatSesiAbsensi(client, school.A.classId, today), /^[0-9a-f-]{36}$/)
  await db.query("select set_config('request.jwt.claim.sub',$1,true)", [people.parentA])
  const message = { id: crypto.randomUUID(), assignment_id: school.A.assignmentId, student_id: school.A.studentId, parent_profile_id: people.parentA, body: 'Data Contoh' }
  assert.equal((await kirimPesan(client, message)).id, message.id)
}))
