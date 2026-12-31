// Ringkasan per peran: antrean kepala sekolah (F2), pekerjaan guru hari ini, dan ringkasan ananda (C-1).
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { actAs } from './helpers/pglite-client.mjs'
import { isolatedOn, people, seedSchool, TODAY } from './helpers/school-fixture.mjs'

let db
let school
const isolated = isolatedOn(() => db)
const rows = async (sql, values) => (await db.query(sql, values)).rows
const as = name => actAs(db, people[name])
const call = async name => (await rows(`select public.${name}() as value`))[0].value
// Menulis sebagai pemilik tabel, dengan auth.uid() pelaku untuk trigger audit.
const actor = async name => {
  await actAs(db, null)
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [people[name]])
}
async function denied(name, rpc) {
  await as(name)
  await db.exec('savepoint tolak')
  await assert.rejects(call(rpc), { code: '42501' }, name)
  await db.exec('rollback to savepoint tolak')
}

before(async () => {
  db = await replayMigrations()
  school = await seedSchool(db)
})
after(() => db?.close())

test('fungsi ringkasan tertutup bagi anonim', async () => {
  for (const name of ['principal_queue', 'teacher_today_summary', 'guardian_overview']) {
    for (const schema of ['public', 'school_private']) {
      const found = await rows('select p.prosecdef,has_function_privilege($3,p.oid,$4) as anon from pg_proc p where p.pronamespace=$1::regnamespace and p.proname=$2', [schema, name, 'anon', 'execute'])
      for (const row of found) {
        assert.equal(row.anon, false, `${schema}.${name}`)
        assert.equal(row.prosecdef, schema === 'school_private', `${schema}.${name}`)
      }
      if (schema === 'public') assert.equal(found.length, 1, name)
    }
  }
})

const emptyQueue = { pending: 0, oldest_at: null }
test('antrean kepala sekolah menampilkan nol dan tertutup bagi peran lain', isolated(async () => {
  await as('principal')
  assert.deepEqual(await call('principal_queue'), {
    queue: { teaching_modules: emptyQueue, school_documents: emptyQueue, teacher_attendance_corrections: emptyQueue, deletion_requests: emptyQueue },
    supervision: { stages: { 1: 0, 2: 0, 3: 0, 4: 0 }, follow_up_overdue: 0 },
  })
  for (const name of ['administrator', 'teacher', 'student', 'parent', 'pending']) await denied(name, 'principal_queue')
}))

test('antrean kepala sekolah menghitung yang menunggu sejak waktu pengajuan', isolated(async () => {
  await as('teacher')
  const [module] = await rows("insert into public.teaching_modules (assignment_id,title,objectives,activities) values ($1,'Data Contoh','Data Contoh','Data Contoh') returning id", [school.assignmentId])
  await db.query("update public.teaching_modules set status='submitted' where id=$1", [module.id])
  await rows("insert into public.teaching_modules (assignment_id,title,objectives,activities) values ($1,'Data Contoh draf','Data Contoh','Data Contoh') returning id", [school.assignmentId])
  const [correction] = await rows(`select id from public.request_teacher_attendance_correction(gen_random_uuid(),${TODAY}-1,(${TODAY}-1+time '07:00') at time zone 'Asia/Makassar',null,'Data Contoh lupa')`)
  await as('administrator')
  await rows("insert into public.deletion_requests (requester_name,subject_type,subject_description,reason) values ('Data Contoh','student','Data Contoh','Data Contoh')")

  await actor('administrator')
  await db.query("update public.teaching_module_events set created_at=now()-interval '9 days' where module_id=$1 and status='submitted'", [module.id])
  await db.query("update public.teacher_attendance_corrections set created_at=now()-interval '2 days' where id=$1", [correction.id])
  await as('principal')
  const { queue } = await call('principal_queue')
  const age = value => Math.round((Date.now() - Date.parse(value)) / 86_400_000)
  assert.deepEqual([queue.teaching_modules.pending, age(queue.teaching_modules.oldest_at)], [1, 9])
  assert.deepEqual([queue.teacher_attendance_corrections.pending, age(queue.teacher_attendance_corrections.oldest_at)], [1, 2])
  assert.equal(queue.deletion_requests.pending, 1)
  assert.deepEqual(queue.school_documents, emptyQueue)
  assert.doesNotMatch(JSON.stringify(queue), /Data Contoh/)
}))

test('waktu tunggu dokumen tidak berubah saat administrator merapikan metadatanya', isolated(async () => {
  await as('teacher')
  const id = crypto.randomUUID()
  const path = `${id}/${crypto.randomUUID()}-contoh.pdf`
  await db.query("insert into public.school_documents (id,category,title,file_path,mime_type,file_size) values ($1,'other','Data Contoh',$2,'application/pdf',10)", [id, path])
  await actor('teacher')
  await db.query("insert into storage.objects (bucket_id,name) values ('school-documents',$1)", [path])
  await as('teacher')
  await db.query("update public.school_documents set status='submitted' where id=$1", [id])
  await actor('administrator')
  await db.query("update public.school_document_events set created_at=now()-interval '8 days' where document_id=$1", [id])
  await as('administrator')
  await db.query("update public.school_documents set title='Data Contoh rapi' where id=$1", [id])
  await as('principal')
  const { school_documents: documents } = (await call('principal_queue')).queue
  assert.equal(documents.pending, 1)
  assert.equal(Math.round((Date.now() - Date.parse(documents.oldest_at)) / 86_400_000), 8)
}))

test('supervisi berjalan dihitung per tahap dan tindak lanjut yang lewat target dipisah', isolated(async () => {
  await as('principal')
  const start = async () => (await rows(`insert into public.academic_supervisions (teacher_id,scheduled_on,focus) values ($1,${TODAY}-30,'Data Contoh') returning id`, [school.teacherId]))[0].id
  await start()
  const steps = [
    "stage=2,preparation='Data Contoh'",
    "stage=3,planning_score=3,instruction_score=3,assessment_score=3,observation_notes='Data Contoh'",
    `stage=4,reflection='Data Contoh',feedback='Data Contoh',follow_up_plan='Data Contoh',target_on=${TODAY}-1`,
  ]
  const finish = ["follow_up_status='complete',follow_up_evaluation='Data Contoh'", 'published_at=now()']
  const advance = async list => {
    const id = await start()
    for (const step of list) await db.query(`update public.academic_supervisions set ${step} where id=$1`, [id])
  }
  await advance(steps)
  await advance([...steps, finish[0]])
  await advance([...steps, ...finish])
  const { supervision } = await call('principal_queue')
  assert.deepEqual(supervision, { stages: { 1: 1, 2: 0, 3: 0, 4: 2 }, follow_up_overdue: 1 })
}))

const quiet = {
  is_holiday: false, lessons_today: 0, attendance: { classes_today: 0, unopened: 0 }, journals_missing: 0, absence_reports_submitted: 0,
  submissions_without_feedback: 0, teaching_modules_returned: 0, school_documents_needs_revision: 0, habits_pending: 0,
}
const summary = async () => { const { day, ...counts } = await call('teacher_today_summary'); assert.match(day, /^\d{4}-\d{2}-\d{2}$/); return counts }
const schedule = (assignment, start = 450) => rows(`select public.save_lesson_schedule(gen_random_uuid(),null,$1,extract(isodow from ${TODAY})::integer,$2,$3,${TODAY}-1,${TODAY}+30,true,'Data Contoh')`, [assignment, start, start + 60])

test('ringkasan guru tertutup bagi peran lain dan nol tanpa pekerjaan', isolated(async () => {
  await as('teacher')
  assert.deepEqual(await summary(), quiet)
  for (const name of ['administrator', 'principal', 'student', 'parent', 'pending']) await denied(name, 'teacher_today_summary')
}))

test('ringkasan guru menghitung pekerjaan kelasnya sendiri saja', isolated(async () => {
  await as('administrator')
  await schedule(school.assignmentId)
  await schedule(school.assignmentId, 600)
  await schedule(school.otherAssignmentId)

  await as('teacher')
  const [task] = await rows(`insert into public.class_materials (assignment_id,title,body,kind,due_on) values ($1,'Data Contoh','Data Contoh','task',${TODAY}+2) returning id`, [school.assignmentId])
  await db.query("update public.class_materials set status='published' where id=$1", [task.id])
  await as('student')
  await db.query("insert into public.task_submissions (task_id,answer) values ($1,'Data Contoh')", [task.id])
  await as('parent')
  await db.query(`insert into public.guardian_absence_reports (request_id,student_id,report_date,reason,absence_kind) values (gen_random_uuid(),$1,${TODAY},'Data Contoh demam','sick')`, [school.studentId])
  await db.query(`insert into public.habit_records (student_id,record_date,habits) values ($1,${TODAY},array_fill(true,array[7]))`, [school.studentId])

  await as('teacher')
  const busy = { ...quiet, lessons_today: 2, attendance: { classes_today: 1, unopened: 1 }, journals_missing: 1, absence_reports_submitted: 1, submissions_without_feedback: 1, habits_pending: 1 }
  assert.deepEqual(await summary(), busy)
  await as('otherTeacher')
  assert.deepEqual(await summary(), { ...quiet, lessons_today: 1, attendance: { classes_today: 1, unopened: 1 }, journals_missing: 1 })

  await as('teacher')
  await db.query(`insert into public.attendance_sessions (class_id,held_on) values ($1,${TODAY})`, [school.classId])
  await db.query(`insert into public.teaching_journals (assignment_id,held_on,topic,activities) values ($1,${TODAY},'Data Contoh','Data Contoh')`, [school.assignmentId])
  const [submission] = await rows('select id from public.task_submissions')
  const [feedback] = await rows("insert into public.task_feedback (submission_id,feedback) values ($1,'Data Contoh') returning id", [submission.id])
  assert.equal((await summary()).submissions_without_feedback, 1, 'umpan balik draf belum terbit')
  await db.query("update public.task_feedback set status='published' where id=$1", [feedback.id])
  assert.deepEqual(await summary(), { ...busy, attendance: { classes_today: 1, unopened: 0 }, journals_missing: 0, submissions_without_feedback: 0 })
}))

test('hari libur sekolah tidak menagih absensi dan jurnal', isolated(async () => {
  await as('administrator')
  await schedule(school.assignmentId)
  await db.query(`insert into public.school_calendar_events (event_date,end_date,kind,title) values (${TODAY}-1,${TODAY}+1,'libur','Data Contoh')`)
  await as('teacher')
  assert.deepEqual(await summary(), { ...quiet, is_holiday: true })
}))

test('modul dan dokumen yang dikembalikan muncul di ringkasan guru penulisnya', isolated(async () => {
  await as('teacher')
  const [module] = await rows("insert into public.teaching_modules (assignment_id,title,objectives,activities) values ($1,'Data Contoh','Data Contoh','Data Contoh') returning id", [school.assignmentId])
  await db.query("update public.teaching_modules set status='submitted' where id=$1", [module.id])
  await as('principal')
  await db.query("update public.teaching_modules set status='returned',review_note='Data Contoh perbaiki' where id=$1", [module.id])
  await as('teacher')
  assert.deepEqual(await summary(), { ...quiet, teaching_modules_returned: 1 })
  await as('otherTeacher')
  assert.deepEqual(await summary(), quiet)
}))

test('ringkasan ananda kosong bagi peran lain dan hanya memuat anak yang tertaut', isolated(async () => {
  for (const name of ['administrator', 'principal', 'teacher', 'student', 'pending']) {
    await as(name)
    assert.deepEqual(await call('guardian_overview'), [], name)
  }
  await as('parent')
  assert.deepEqual(await call('guardian_overview'), [{
    id: school.studentId, name: 'Data Contoh Murid A', class_name: 'Data Contoh Kelas A',
    attendance_today: null, tasks_due: { count: 0, nearest_due_on: null }, pending_reports: 0, habit_today: null,
  }])
}))

test('ringkasan ananda membedakan belum diisi, sudah diisi, dan dua anak di kelas berbeda', isolated(async () => {
  await actor('administrator')
  await school.link(people.parent, school.siblingId)
  await as('teacher')
  for (const [days, status] of [[1, 'published'], [3, 'published'], [4, 'published'], [2, 'draft']]) {
    const [task] = await rows(`insert into public.class_materials (assignment_id,title,body,kind,due_on) values ($1,'Data Contoh','Data Contoh','task',${TODAY}+$2::int) returning id`, [school.assignmentId, days])
    if (status === 'published') await db.query("update public.class_materials set status='published' where id=$1", [task.id])
  }
  const [session] = await rows(`insert into public.attendance_sessions (class_id,held_on) values ($1,${TODAY}) returning id`, [school.classId])
  await as('parent')
  await db.query(`insert into public.guardian_absence_reports (request_id,student_id,report_date,reason,absence_kind) values (gen_random_uuid(),$1,${TODAY},'Data Contoh demam','sick')`, [school.studentId])
  await db.query(`insert into public.habit_records (student_id,record_date,habits) values ($1,${TODAY},array_fill(true,array[7]))`, [school.studentId])

  const [first, second] = await call('guardian_overview')
  const [{ due }] = await rows(`select (${TODAY}+1)::text as due`)
  assert.deepEqual(first.tasks_due, { count: 2, nearest_due_on: due })
  assert.deepEqual([first.attendance_today, first.pending_reports, first.habit_today], [{ status: null, updated_at: null }, 1, 'pending'])
  assert.deepEqual([second.id, second.class_name, second.attendance_today, second.tasks_due.count, second.pending_reports, second.habit_today],
    [school.siblingId, 'Data Contoh Kelas B', null, 0, 0, null])

  await as('teacher')
  const [record] = await rows('select id,revision from public.attendance_records where session_id=$1', [session.id])
  await rows('select public.record_attendance($1,$2)', [session.id, JSON.stringify([{ id: record.id, status: 'present', revision: record.revision, reason: '' }])])
  await as('parent')
  const [updated] = await call('guardian_overview')
  assert.equal(updated.attendance_today.status, 'present')
  assert.ok(updated.attendance_today.updated_at)
  await as('otherParent')
  assert.deepEqual((await call('guardian_overview')).map(child => [child.id, child.pending_reports, child.habit_today]), [[school.siblingId, 0, null]])
}))

test('laporan yang menunggu hanya milik wali itu sendiri', isolated(async () => {
  await actor('administrator')
  await school.link(people.otherParent, school.studentId)
  await as('otherParent')
  await db.query(`insert into public.guardian_absence_reports (request_id,student_id,report_date,reason,absence_kind) values (gen_random_uuid(),$1,${TODAY},'Data Contoh demam','sick')`, [school.studentId])
  await as('parent')
  assert.equal((await call('guardian_overview'))[0].pending_reports, 0)
}))

test('ringkasan ananda tertutup setelah relasi dicabut atau murid dinonaktifkan', isolated(async () => {
  await actor('administrator')
  await db.query('update public.students set is_active=false where id=$1', [school.studentId])
  await as('parent')
  assert.deepEqual(await call('guardian_overview'), [])
  await actor('administrator')
  await db.query('update public.students set is_active=true where id=$1', [school.studentId])
  await db.query('delete from public.parent_student_relationships where parent_profile_id=$1', [people.parent])
  await as('parent')
  assert.deepEqual(await call('guardian_overview'), [])
}))
