// scripts/impor-murid.mjs: pembacaan CSV dan RPC import_students terhadap semua migration.
import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'
import { parseStudentsCsv } from '../scripts/lib/student-csv.mjs'
import { actAs } from './helpers/pglite-client.mjs'

const admin = '72000000-0000-4000-8000-000000000001'
const teacher = '72000000-0000-4000-8000-000000000002'
let db

const count = async table => (await db.query(`select count(*)::int as n from public.${table}`)).rows[0].n
async function call(rows, { actor = admin, role = 'service_role' } = {}) {
  await db.exec(`savepoint panggil; set local role ${role}`)
  try {
    if (role === 'service_role') await db.query('select school_gate.check_request()')
    const { rows: [row] } = await db.query('select public.import_students($1,$2::jsonb) as result', [actor, JSON.stringify(rows)])
    await db.exec('reset role')
    return row.result
  } catch (error) {
    await db.exec('rollback to savepoint panggil')
    throw error
  }
}
const pupil = (line, code, name, className = 'Kelas 1') => ({ line, code, name, class: className })

before(async () => {
  db = await replayMigrations()
  for (const [id, role] of [[admin, 'administrator'], [teacher, 'teacher']]) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role=$1 where id=$2', [role, id])
  }
  const { rows: [year] } = await db.query("insert into public.academic_years (name,starts_on,ends_on,is_active) values ('Data Contoh','2026-07-01','2027-06-30',true) returning id")
  for (const [name, capacity] of [['Kelas 1', 2], ['Kelas 2', 28]]) {
    await db.query('insert into public.school_classes (academic_year_id,name,grade,capacity) values ($1,$2,1,$3)', [year.id, name, capacity])
  }
})
after(() => db?.close())
beforeEach(async () => { await actAs(db, null); await db.exec('begin') })
const isolated = body => async () => { try { await body() } finally { await db.exec('rollback') } }

test('impor menyimpan murid dan kelasnya, dan aman diulang', isolated(async () => {
  const rows = [pupil(2, 'A1', 'Data Contoh Satu'), pupil(3, 'A2', 'Data Contoh Dua', 'kelas 2')]
  assert.deepEqual(await call(rows), { saved: true, created: 2, enrolled: 2, unchanged: 0 })
  assert.deepEqual(await call(rows), { saved: true, created: 0, enrolled: 0, unchanged: 2 })
  const { rows: stored } = await db.query('select s.code,c.name,s.created_by,e.created_by as enrolled_by from public.class_enrollments e join public.students s on s.id=e.student_id join public.school_classes c on c.id=e.class_id order by s.code')
  assert.deepEqual(stored, [
    { code: 'A1', name: 'Kelas 1', created_by: admin, enrolled_by: admin },
    { code: 'A2', name: 'Kelas 2', created_by: admin, enrolled_by: admin },
  ])
}))

test('satu baris bermasalah membatalkan semuanya dan setiap masalah disebutkan', isolated(async () => {
  await call([pupil(2, 'LAMA', 'Data Contoh Lama', 'Kelas 2')])
  const result = await call([
    pupil(2, 'BARU', 'Data Contoh Baru'),
    pupil(3, 'LAMA', 'Data Contoh Orang Lain', 'Kelas 2'),
    pupil(4, 'B2', 'Data Contoh', 'Kelas 9'),
    pupil(5, 'b kecil', 'Data Contoh'),
  ])
  assert.equal(result.saved, false)
  assert.deepEqual(result.problems.map(item => item.line), [3, 4, 5])
  assert.match(result.problems[0].message, /nama lain/)
  assert.match(result.problems[1].message, /kelas tidak ditemukan/)
  assert.equal(await count('students'), 1)
  const [moved] = (await call([pupil(2, 'LAMA', 'Data  contoh lama')])).problems
  assert.match(moved.message, /kelas lain/)
}))

test('kapasitas kelas diperiksa sebelum ada yang disimpan', isolated(async () => {
  const result = await call([pupil(2, 'A', 'Data Contoh'), pupil(3, 'B', 'Data Contoh'), pupil(4, 'C', 'Data Contoh')])
  assert.deepEqual(result, { saved: false, problems: [{ line: 2, message: 'kapasitas Kelas 1 tidak cukup' }] })
  assert.equal(await count('students'), 0)
  await call([pupil(2, 'A', 'Data Contoh')])
  assert.equal((await call([pupil(2, 'A', 'Data Contoh'), pupil(3, 'B', 'Data Contoh')])).enrolled, 1)
}))

test('hanya operator atas nama administrator yang boleh mengimpor', isolated(async () => {
  const rows = [pupil(2, 'A', 'Data Contoh')]
  await assert.rejects(call(rows, { actor: teacher }), { code: '42501' })
  await actAs(db, admin)
  await db.exec('reset role')
  for (const role of ['authenticated', 'anon']) await assert.rejects(call(rows, { role }), { code: '42501' }, role)
  await assert.rejects(call([]), { code: '22023' })
}))

test('CSV Excel Indonesia dibaca, kode dirapikan, dan kelas boleh berupa angka', () => {
  const { rows, errors } = parseStudentsCsv('\uFEFFKode;Nama;Kelas\r\nab-1;"Data; Contoh";1\r\n\r\n002;Data Contoh Dua;Kelas 2\r\n')
  assert.deepEqual(errors, [])
  assert.deepEqual(rows, [
    { line: 2, code: 'AB-1', name: 'Data; Contoh', class: 'Kelas 1' },
    { line: 4, code: '002', name: 'Data Contoh Dua', class: 'Kelas 2' },
  ])
})

test('CSV yang salah dilaporkan per baris tanpa menampilkan nama murid', () => {
  const { errors } = parseStudentsCsv('kode,nama,kelas\n1.23E+09,Data Rahasia,1\nA,,1\nB,Data Rahasia,\nC,Data Rahasia,1\nc,Data Rahasia,1\nD,Data Rahas\uFFFDa,1')
  assert.deepEqual(errors.map(item => item.line), [2, 3, 4, 6, 7])
  assert.doesNotMatch(JSON.stringify(errors), /Rahas/)
  assert.match(parseStudentsCsv('nama,kelas\nx,1').errors[0].message, /kode, nama, kelas/)
})
