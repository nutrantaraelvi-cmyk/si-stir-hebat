// Daftar penerima komunikasi lewat fungsi API asli terhadap semua migration (PGlite).
import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { indeksPenerima, kirimPesan, kunciPenerima, semuaPenerima } from '../src/features/komunikasi/api/index.ts'
import { actAs, createPgliteClient } from './helpers/pglite-client.mjs'

const FAMILIES = 27 // lebih dari satu halaman (25)
const id = n => `90000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ids = { administrator: id(1), homeroom: id(2), sport: id(3), parent: id(101) }
const pair = row => `${row.student_id}:${row.parent_profile_id}`
let db
let client
let families

const one = async (sql, values) => (await db.query(sql, values)).rows[0]
async function addProfile(profileId, role, name) {
  await db.query('insert into auth.users (id) values ($1)', [profileId])
  await db.query('update public.profiles set role=$1, full_name=$2 where id=$3', [role, name, profileId])
}

before(async () => {
  db = await replayMigrations()
  client = createPgliteClient(db)
  await addProfile(ids.administrator, 'administrator', 'Data Contoh Administrator')
  const teachers = {}
  for (const name of ['homeroom', 'sport']) {
    await addProfile(ids[name], 'teacher', `Data Contoh ${name}`)
    teachers[name] = (await one('insert into public.teachers (code,name,profile_id,created_by) values ($1,$2,$3,$4) returning id', [name.toUpperCase(), `Data Contoh Guru ${name}`, ids[name], ids.administrator])).id
  }
  const year = (await one("insert into public.academic_years (name,starts_on,ends_on,is_active) values ('Data Contoh',current_date-100,current_date+100,true) returning id")).id
  const classId = (await one("insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,'Data Contoh 1A',1,30) returning id", [year])).id
  const students = []
  for (let n = 1; n <= FAMILIES; n += 1) {
    await addProfile(id(100 + n), 'parent', `Data Contoh Wali ${n}`)
    const student = (await one('insert into public.students (code,name,created_by) values ($1,$2,$3) returning id', [`S${n}`, `Data Contoh Murid ${n}`, ids.administrator])).id
    await db.query('insert into public.parent_student_relationships (parent_profile_id,student_id,verified_by) values ($1,$2,$3)', [id(100 + n), student, ids.administrator])
    students.push({ student_id: student, parent_profile_id: id(100 + n) })
  }
  families = students.map(pair).sort()
  await actAs(db, ids.administrator)
  for (const [teacher, codes] of [[teachers.homeroom, ['MTK', 'BIN', 'IPAS', 'PPKN']], [teachers.sport, ['PJOK']]]) {
    for (const code of codes) {
      const subject = (await one('insert into public.subjects (code,name) values ($1,$2) returning id', [code, `Data Contoh ${code}`])).id
      await db.query('insert into public.teacher_assignments (teacher_id,class_id,subject_id) values ($1,$2,$3)', [teacher, classId, subject])
    }
  }
  for (const { student_id: student } of students) await db.query('insert into public.class_enrollments (student_id,class_id) values ($1,$2)', [student, classId])
})
after(() => db?.close())

test('guru dengan banyak mapel dapat menghubungi setiap wali, masing-masing tepat satu kali', async () => {
  for (const teacher of ['homeroom', 'sport']) {
    await actAs(db, ids[teacher])
    const { items, truncated } = await semuaPenerima(client)
    assert.equal(truncated, false)
    assert.deepEqual(items.map(pair).sort(), families, teacher)
    assert.deepEqual([...new Set(items.map(item => item.teacher_name))], [`Data Contoh Guru ${teacher}`])
  }
})

test('wali mendapat satu baris per guru, dengan penugasan yang sama seperti di pihak guru', async () => {
  await actAs(db, ids.homeroom)
  const target = (await semuaPenerima(client)).items.find(item => item.parent_profile_id === ids.parent)
  const { assignment_id, student_id, parent_profile_id } = target
  // Penugasan tertua: menambah mapel di tengah tahun tidak mengganti pasangan di riwayat.
  const oldest = await one('select a.id from public.teacher_assignments a join public.teachers t on t.id=a.teacher_id where t.profile_id=$1 order by a.created_at limit 1', [ids.homeroom])
  assert.equal(assignment_id, oldest.id)
  await kirimPesan(client, { id: crypto.randomUUID(), assignment_id, student_id, parent_profile_id, body: 'Data Contoh pesan' })

  await actAs(db, ids.parent)
  const { items } = await semuaPenerima(client)
  assert.deepEqual(items.map(item => item.teacher_name), ['Data Contoh Guru homeroom', 'Data Contoh Guru sport'])
  const [message] = (await db.query('select assignment_id,student_id from public.communication_messages')).rows
  assert.equal(items.find(item => item.assignment_id === message.assignment_id && item.student_id === message.student_id)?.teacher_name, 'Data Contoh Guru homeroom')
})

// Sebelum daftar diringkas, guru bisa memilih penugasan mapel mana pun; pesan itu tetap ada.
test('nama pada riwayat tetap ada untuk pesan yang memakai penugasan mapel lain', async () => {
  await actAs(db, ids.homeroom)
  const target = (await semuaPenerima(client)).items.find(item => item.parent_profile_id === ids.parent)
  assert.equal(target.assignment_ids.length, 4)
  const { student_id, parent_profile_id } = target
  const latest = await one('select a.id from public.teacher_assignments a join public.teachers t on t.id=a.teacher_id where t.profile_id=$1 order by a.created_at desc limit 1', [ids.homeroom])
  assert.notEqual(latest.id, target.assignment_id)
  const message = await kirimPesan(client, { id: crypto.randomUUID(), assignment_id: latest.id, student_id, parent_profile_id, body: 'Data Contoh pesan lama' })
  for (const reader of ['homeroom', 'parent']) {
    await actAs(db, ids[reader])
    const found = indeksPenerima((await semuaPenerima(client)).items).get(kunciPenerima(message))
    assert.deepEqual([found?.teacher_name, found?.student_name, found?.parent_name], ['Data Contoh Guru homeroom', 'Data Contoh Murid 1', 'Data Contoh Wali 1'], reader)
  }
})

test('akun di luar relasi tidak mendapat penerima', async () => {
  await actAs(db, ids.administrator)
  assert.deepEqual((await semuaPenerima(client)).items, [])
})
