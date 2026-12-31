// Sekolah Data Contoh untuk tes RLS: satu kelas, satu mapel, dua guru, dua murid, dua wali.
import { actAs } from './pglite-client.mjs'

export const people = {
  administrator: '72000000-0000-4000-8000-000000000001',
  principal: '72000000-0000-4000-8000-000000000002',
  teacher: '72000000-0000-4000-8000-000000000003',
  otherTeacher: '72000000-0000-4000-8000-000000000004',
  student: '72000000-0000-4000-8000-000000000005',
  parent: '72000000-0000-4000-8000-000000000006',
  otherParent: '72000000-0000-4000-8000-000000000007',
  pending: '72000000-0000-4000-8000-000000000008',
}
const roleOf = name => ({ otherTeacher: 'teacher', otherParent: 'parent' })[name] ?? name

export const TODAY = "(now() at time zone 'Asia/Makassar')::date"

export async function seedSchool(db) {
  const one = async (sql, values) => (await db.query(sql, values)).rows[0].id
  await actAs(db, null)
  for (const [name, id] of Object.entries(people)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [roleOf(name), `Data Contoh ${name}`, id])
  }
  // Trigger mengisi created_by dari auth.uid(), sementara peran basis data tetap pemilik tabel.
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [people.administrator])
  const year = await one("insert into public.academic_years (name,starts_on,ends_on) values ('Data Contoh',current_date-200,current_date+200) returning id")
  const addClass = name => one('insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,$2,1,30) returning id', [year, name])
  const classId = await addClass('Data Contoh Kelas A')
  const otherClassId = await addClass('Data Contoh Kelas B')
  const subjectId = await one("insert into public.subjects (code,name) values ('CONTOH','Data Contoh Mapel') returning id")
  const addTeacher = name => one('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4) returning id', [name.toUpperCase(), `Data Contoh Guru ${name}`, people[name], people.administrator])
  const teacherId = await addTeacher('teacher')
  const otherTeacherId = await addTeacher('otherTeacher')
  const addStudent = async (code, target, profile = null) => {
    const id = await one('insert into public.students (code,name,profile_id,created_by) values ($1,$2,$3,$4) returning id', [code, `Data Contoh Murid ${code}`, profile, people.administrator])
    await db.query('insert into public.class_enrollments (student_id,class_id) values ($1,$2)', [id, target])
    return id
  }
  const studentId = await addStudent('A', classId, people.student)
  const siblingId = await addStudent('B', otherClassId)
  const assign = (teacher, target) => one('insert into public.teacher_assignments (teacher_id,class_id,subject_id) values ($1,$2,$3) returning id', [teacher, target, subjectId])
  const assignmentId = await assign(teacherId, classId)
  const otherAssignmentId = await assign(otherTeacherId, otherClassId)
  const link = (parent, student) => db.query('insert into public.parent_student_relationships (parent_profile_id,student_id,verified_by) values ($1,$2,$3)', [parent, student, people.administrator])
  await link(people.parent, studentId)
  await link(people.otherParent, siblingId)
  await actAs(db, null)
  return { classId, otherClassId, subjectId, teacherId, otherTeacherId, studentId, siblingId, assignmentId, otherAssignmentId, link }
}

// Setiap tes berjalan dalam transaksi yang dibatalkan, sehingga data tidak saling terbawa.
export const isolatedOn = getDb => body => async () => {
  const db = getDb()
  await actAs(db, null)
  await db.exec('begin')
  try { await body() } finally { await db.exec('rollback') }
}
