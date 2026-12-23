import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

// Pengingat terjadwal: semua migration diputar ulang di PGlite (tanpa pg_cron),
// lalu fungsi pengingat dipanggil dengan waktu tetap. Tanpa koneksi hosted.
const ID = {
  admin: '10000000-0000-4000-8000-000000000001',
  principal: '10000000-0000-4000-8000-000000000002',
  teacherA: '10000000-0000-4000-8000-000000000003',
  teacherB: '10000000-0000-4000-8000-000000000004',
  student: '10000000-0000-4000-8000-000000000005',
  parent: '10000000-0000-4000-8000-000000000006',
  pendingOld: '10000000-0000-4000-8000-000000000007',
  pendingUnverified: '10000000-0000-4000-8000-000000000008',
  pendingNew: '10000000-0000-4000-8000-000000000009',
  year: '20000000-0000-4000-8000-000000000001',
  class: '20000000-0000-4000-8000-000000000002',
  subject: '20000000-0000-4000-8000-000000000003',
  tA: '20000000-0000-4000-8000-000000000004',
  tB: '20000000-0000-4000-8000-000000000005',
  assignment: '20000000-0000-4000-8000-000000000006',
  schedule: '20000000-0000-4000-8000-000000000007',
  s1: '20000000-0000-4000-8000-000000000008',
  s2: '20000000-0000-4000-8000-000000000009',
  taskTue: '30000000-0000-4000-8000-000000000001',
  taskFar: '30000000-0000-4000-8000-000000000002',
  taskDraft: '30000000-0000-4000-8000-000000000003',
  taskMon: '30000000-0000-4000-8000-000000000004',
  reportOld: '30000000-0000-4000-8000-000000000005',
  reportNew: '30000000-0000-4000-8000-000000000006',
  attendance: '30000000-0000-4000-8000-000000000007',
  correction: '30000000-0000-4000-8000-000000000008',
}

// Senin 11 Januari 2027 dalam WITA. Sabtu 9, Minggu 10, Senin 25 libur.
const MON = '2027-01-11'
const at = (date, clock) => `${date} ${clock}+08`
let db

const run = async (kind, asOf) =>
  (await db.query('select school_private.run_scheduled_reminders($1,$2::timestamptz) as n', [kind, asOf])).rows[0].n
const inbox = async who =>
  (await db.query(
    "select category, reference_type, reference_id, priority, title, body from public.notifications where recipient_profile_id=$1 and event_key like 'reminder:%' order by created_at, event_key",
    [ID[who]])).rows
const clearReminders = () => db.query("delete from public.notifications where event_key like 'reminder:%'")

before(async () => {
  db = new PGlite()
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role authenticator nologin;
    create schema auth;
    create schema storage;
    create table storage.buckets (id text primary key, name text not null, public boolean not null, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text not null, name text not null, primary key (bucket_id, name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, delete on storage.objects to anon, authenticated;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb not null default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, status text not null);
    create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$ begin return; end; $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `)
  const dir = new URL('../supabase/migrations/', import.meta.url)
  for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(name, dir), 'utf8'))
  }

  // Data Contoh. Trigger dimatikan saat mengisi agar guard fitur lain tidak ikut diuji di sini.
  await db.exec('set session_replication_role = replica')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [ID.admin])
  const profiles = [
    ['admin', 'administrator'], ['principal', 'principal'], ['teacherA', 'teacher'], ['teacherB', 'teacher'],
    ['student', 'student'], ['parent', 'parent'], ['pendingOld', 'pending'], ['pendingUnverified', 'pending'], ['pendingNew', 'pending'],
  ]
  const created = { pendingOld: at('2027-01-07', '08:00'), pendingUnverified: at('2027-01-07', '08:00'), pendingNew: at('2027-01-10', '08:00') }
  for (const [who, role] of profiles) {
    const confirmed = who === 'pendingUnverified' ? null : at('2027-01-01', '08:00')
    await db.query('insert into auth.users (id,email,email_confirmed_at) values ($1,$2,$3)', [ID[who], `${who}@contoh.test`, confirmed])
    await db.query("insert into public.profiles (id,full_name,role,created_at) values ($1,'Data Contoh',$2,$3)", [ID[who], role, created[who] ?? at('2026-07-01', '08:00')])
  }
  await db.query("insert into public.academic_years (id,name,starts_on,ends_on,is_active) values ($1,'Data Contoh 2026/2027','2026-07-01','2027-06-30',true)", [ID.year])
  await db.query("insert into public.school_classes (id,academic_year_id,name,grade,capacity) values ($1,$2,'Data Contoh 1A',1,30)", [ID.class, ID.year])
  await db.query("insert into public.subjects (id,code,name) values ($1,'MTK','Data Contoh Matematika')", [ID.subject])
  await db.query("insert into public.teachers (id,code,name,profile_id,created_by) values ($1,'GA','Data Contoh Guru A',$2,$3),($4,'GB','Data Contoh Guru B',$5,$3)", [ID.tA, ID.teacherA, ID.admin, ID.tB, ID.teacherB])
  await db.query('insert into public.teacher_assignments (id,teacher_id,class_id,subject_id,academic_year_id,created_by) values ($1,$2,$3,$4,$5,$6)', [ID.assignment, ID.tA, ID.class, ID.subject, ID.year, ID.admin])
  await db.query(`insert into public.lesson_schedules (id,assignment_id,teacher_id,class_id,class_name,teacher_name,subject_name,weekday,start_minute,end_minute,effective_from,effective_until,created_by)
    values ($1,$2,$3,$4,'1A','Guru A','Matematika',1,450,520,'2026-07-01','2027-06-30',$5)`, [ID.schedule, ID.assignment, ID.tA, ID.class, ID.admin])
  await db.query("insert into public.students (id,code,name,profile_id,created_by) values ($1,'S1','Data Contoh Murid 1',$2,$3),($4,'S2','Data Contoh Murid 2',null,$3)", [ID.s1, ID.student, ID.admin, ID.s2])
  await db.query('insert into public.class_enrollments (student_id,class_id,academic_year_id) values ($1,$3,$4),($2,$3,$4)', [ID.s1, ID.s2, ID.class, ID.year])
  await db.query('insert into public.parent_student_relationships (parent_profile_id,student_id,verified_by) values ($1,$2,$4),($1,$3,$4)', [ID.parent, ID.s1, ID.s2, ID.admin])
  const task = (taskId, status, due) => db.query(
    `insert into public.class_materials (id,assignment_id,class_id,author_id,class_name,subject_name,title,body,status,kind,due_on,published_at)
     values ($1,$2,$3,$4,'1A','Matematika','Data Contoh Tugas','Data Contoh isi',$5,'task',$6,case when $5='published' then now() end)`,
    [taskId, ID.assignment, ID.class, ID.teacherA, status, due])
  await task(ID.taskTue, 'published', '2027-01-12')
  await task(ID.taskFar, 'published', '2027-01-20')
  await task(ID.taskDraft, 'draft', '2027-01-12')
  await task(ID.taskMon, 'published', '2027-01-11')
  await db.query("insert into public.task_submissions (task_id,student_id,submitted_by,student_name,answer) values ($1,$2,$3,'Data Contoh','Data Contoh jawaban')", [ID.taskTue, ID.s1, ID.student])
  await db.query(`insert into public.guardian_absence_reports (id,request_id,student_id,parent_profile_id,report_date,reason,created_at)
    values ($1,gen_random_uuid(),$3,$4,'2027-01-07','Data Contoh',$5),($2,gen_random_uuid(),$3,$4,'2027-01-10','Data Contoh',$6)`,
  [ID.reportOld, ID.reportNew, ID.s1, ID.parent, at('2027-01-07', '07:00'), at('2027-01-10', '12:00')])
  await db.query("insert into public.teacher_attendance (id,teacher_profile_id,attendance_on,check_in_at,check_in_request_id) values ($1,$2,'2027-01-07',$3,gen_random_uuid())", [ID.attendance, ID.teacherA, at('2027-01-07', '07:00')])
  await db.query("insert into public.teacher_attendance_corrections (id,request_id,attendance_id,requester_profile_id,proposed_check_in_at,reason,created_at) values ($1,gen_random_uuid(),$2,$3,$4,'Data Contoh alasan',$5)",
    [ID.correction, ID.attendance, ID.teacherA, at('2027-01-07', '06:55'), at('2027-01-07', '09:00')])
  await db.query("insert into public.school_calendar_events (event_date,kind,title,created_by) values ('2027-01-25','libur','Data Contoh Libur',$1)", [ID.admin])
  await db.exec('set session_replication_role = origin')
  // pg_cron berjalan tanpa JWT: auth.uid() kosong.
  await db.query("select set_config('request.jwt.claim.sub','',false)")
})

after(() => db?.close())

test('jadwal cron dilewati dengan aman saat pg_cron tidak tersedia', async () => {
  const { rows } = await db.query("select count(*)::int n from pg_extension where extname='pg_cron'")
  assert.equal(rows[0].n, 0)
})

test('hari sekolah: Senin-Sabtu dalam tahun ajaran aktif, bukan Minggu atau tanggal libur kalender sekolah', async () => {
  const day = async d => (await db.query('select school_private.is_school_day($1::date) as ok', [d])).rows[0].ok
  assert.equal(await day(MON), true)
  assert.equal(await day('2027-01-09'), true)
  assert.equal(await day('2027-01-10'), false)
  assert.equal(await day('2027-01-25'), false)
  assert.equal(await day('2027-07-05'), false, 'Senin di luar tahun ajaran aktif')
  assert.equal(await run('habit', at('2027-07-05', '19:00')), 0)
})

test('absensi: hanya guru berjadwal hari itu, sekali per kelas per hari', async () => {
  await clearReminders()
  assert.equal(await run('attendance', at(MON, '09:00')), 1)
  assert.equal(await run('attendance', at(MON, '09:00')), 0)
  assert.deepEqual((await inbox('teacherA')).map(n => [n.category, n.reference_type, n.reference_id]), [['attendance', 'school_class', ID.class]])
  assert.equal((await inbox('teacherB')).length, 0)
  assert.equal(await run('attendance', at('2027-01-12', '09:00')), 0, 'tidak ada jadwal Selasa')
  assert.equal(await run('attendance', at('2027-01-10', '09:00')), 0, 'Minggu')
  assert.equal(await run('attendance', at('2027-01-25', '09:00')), 0, 'libur')
  await db.exec('set session_replication_role = replica')
  await db.query("insert into public.attendance_sessions (class_id,held_on,created_by) values ($1,'2027-01-18',$2)", [ID.class, ID.teacherA])
  await db.exec('set session_replication_role = origin')
  assert.equal(await run('attendance', at('2027-01-18', '09:00')), 0, 'sesi sudah dibuat')
})

test('tenggat tugas: tugas terbit sampai hari sekolah berikutnya, kecuali yang sudah dikumpulkan', async () => {
  await clearReminders()
  assert.equal(await run('task_deadline', at(MON, '16:00')), 1)
  assert.equal((await inbox('student')).length, 0, 'murid 1 sudah mengumpulkan')
  assert.deepEqual((await inbox('parent')).map(n => [n.category, n.reference_type, n.reference_id]), [['learning', 'class_material', ID.taskTue]])
  assert.equal(await run('task_deadline', at(MON, '16:00')), 0)

  await clearReminders()
  assert.equal(await run('task_deadline', at('2027-01-09', '16:00')), 2, 'Sabtu mencakup tugas Senin')
  assert.deepEqual((await inbox('student')).map(n => n.reference_id), [ID.taskMon])
  assert.deepEqual((await inbox('parent')).map(n => n.reference_id), [ID.taskMon])
  assert.equal(await run('task_deadline', at('2027-01-10', '16:00')), 0, 'Minggu')
})

test('tinjauan tertunda: lebih dari 2 hari, satu ringkasan per penerima per hari', async () => {
  await clearReminders()
  assert.equal(await run('pending_review', at(MON, '07:00')), 3)
  assert.equal(await run('pending_review', at(MON, '07:00')), 0)
  assert.deepEqual((await inbox('teacherA')).map(n => [n.category, n.reference_type, n.reference_id]), [['absence_report', 'absence_report', ID.reportOld]])
  assert.match((await inbox('teacherA'))[0].body, /1 laporan/)
  assert.equal((await inbox('teacherB')).length, 0)
  assert.deepEqual((await inbox('principal')).map(n => [n.category, n.reference_type, n.reference_id]), [['teacher_attendance', 'teacher_attendance_correction', ID.correction]])
  assert.deepEqual((await inbox('admin')).map(n => [n.category, n.reference_type, n.reference_id]), [['account', 'account', ID.pendingOld]])
  assert.match((await inbox('admin'))[0].body, /1 pendaftar/)
  assert.equal(await run('pending_review', at('2027-01-08', '07:00')), 0, 'belum lewat 2 hari')
})

test('7 Kebiasaan: satu ajakan per wali per hari sampai semua anak tercatat', async () => {
  await clearReminders()
  assert.equal(await run('habit', at(MON, '19:00')), 1)
  const [note] = await inbox('parent')
  assert.equal(note.category, 'habit')
  assert.doesNotMatch(`${note.title} ${note.body}`, /Data Contoh|belum mengisi|lupa/i)
  assert.equal(await run('habit', at(MON, '19:00')), 0)
  await db.exec('set session_replication_role = replica')
  await db.query("insert into public.habit_records (student_id,record_date,habits,updated_by) values ($1,'2027-01-18',array[true,true,true,true,true,true,true],$3),($2,'2027-01-18',array[true,false,true,true,true,true,true],$3)", [ID.s1, ID.s2, ID.parent])
  await db.exec('set session_replication_role = origin')
  assert.equal(await run('habit', at('2027-01-18', '19:00')), 0)
})

test('isi pengingat umum: tanpa nama, judul tugas, atau alasan', async () => {
  const { rows } = await db.query("select title||' '||body as text from public.notifications where event_key like 'reminder:%'")
  for (const { text } of rows) assert.doesNotMatch(text, /Data Contoh/)
})

test('jenis tidak dikenal ditolak; peran aplikasi tidak dapat menjalankan pengingat', async () => {
  await assert.rejects(run('lainnya', at(MON, '07:00')), /Unknown reminder kind/)
  for (const role of ['authenticated', 'anon']) {
    await db.exec(`set role ${role}`)
    try {
      await assert.rejects(db.query("select school_private.run_scheduled_reminders('habit')"), /permission denied/)
    } finally {
      await db.exec('reset role')
    }
  }
})
