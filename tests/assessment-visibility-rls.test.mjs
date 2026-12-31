// Draf asesmen hanya terbaca penulisnya (D31 no. 22, K-03) dan koreksi nilai diberitahukan (G-15, C-7).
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

before(async () => {
  db = await replayMigrations()
  school = await seedSchool(db)
})
after(() => db?.close())

async function draft() {
  await as('teacher')
  const [{ id }] = await rows(`insert into public.assessments (assignment_id,title,assessment_type,held_on,maximum_score) values ($1,'Data Contoh','formative',${TODAY},100) returning id`, [school.assignmentId])
  const [result] = await rows('select id from public.assessment_results where assessment_id=$1', [id])
  await grade(result.id, 60)
  return { id, resultId: result.id }
}
const grade = (id, score, reason = '', feedback = '') => db.query('update public.assessment_results set score=$2,change_reason=$3,feedback=$4 where id=$1', [id, score, reason, feedback])
const publish = id => db.query("update public.assessments set status='published' where id=$1", [id])
const visible = async () => Promise.all(['assessments', 'assessment_results', 'assessment_result_events'].map(async table => (await rows(`select 1 from public.${table}`)).length))
const corrections = async () => {
  await actAs(db, null)
  return rows("select recipient_profile_id as recipient,title,body,reference_type,reference_id from public.notifications where event_key like 'assessment_result_event:%' order by recipient_profile_id,created_at")
}

test('draf asesmen, nilai, dan riwayatnya hanya terbaca guru penulis', isolated(async () => {
  await draft()
  for (const name of ['administrator', 'principal', 'otherTeacher', 'student', 'parent', 'pending']) {
    await as(name)
    assert.deepEqual(await visible(), [0, 0, 0], name)
  }
  await as('teacher')
  assert.deepEqual(await visible(), [1, 1, 1])
}))

test('asesmen terbit terbaca administrator dan kepala sekolah, dan keluarga hanya melihat hasilnya', isolated(async () => {
  const { id } = await draft()
  await publish(id)
  for (const name of ['administrator', 'principal']) {
    await as(name)
    assert.deepEqual(await visible(), [1, 1, 1], name)
  }
  for (const name of ['student', 'parent']) {
    await as(name)
    assert.deepEqual(await visible(), [1, 1, 0], name)
  }
  for (const name of ['otherTeacher', 'otherParent', 'pending']) {
    await as(name)
    assert.deepEqual(await visible(), [0, 0, 0], name)
  }
}))

test('nilai yang diisi saat draf tidak memicu kabar koreksi', isolated(async () => {
  const { id, resultId } = await draft()
  await grade(resultId, 65)
  await publish(id)
  assert.deepEqual(await corrections(), [])
}))

test('setiap koreksi nilai sesudah terbit dikabarkan ke murid dan walinya tanpa isi nilai', isolated(async () => {
  const { id, resultId } = await draft()
  await publish(id)
  await grade(resultId, 87, 'Data Contoh salah hitung')
  await grade(resultId, 91, 'Data Contoh salah hitung lagi')
  const sent = await corrections()
  assert.deepEqual(sent.map(row => row.recipient), [people.student, people.student, people.parent, people.parent])
  for (const row of sent) {
    assert.equal(row.reference_type, 'assessment')
    assert.equal(row.reference_id, id)
    assert.doesNotMatch(`${row.title} ${row.body}`, /87|91|60|Data Contoh/)
  }
}))

test('mengubah umpan balik saja sesudah terbit bukan koreksi nilai', isolated(async () => {
  const { id, resultId } = await draft()
  await publish(id)
  await grade(resultId, 60, 'Data Contoh ejaan catatan', 'Data Contoh catatan')
  assert.deepEqual(await corrections(), [])
}))

test('wali yang relasinya dicabut tidak menerima kabar koreksi', isolated(async () => {
  const { id, resultId } = await draft()
  await publish(id)
  await actAs(db, null)
  await db.query('delete from public.parent_student_relationships where parent_profile_id=$1', [people.parent])
  await as('teacher')
  await grade(resultId, 70, 'Data Contoh salah hitung')
  assert.deepEqual((await corrections()).map(row => row.recipient), [people.student])
}))
