// supabase/operasional/bersihkan-data-uji.sql menghapus data UAT dari produksi
// (GO_LIVE langkah 11). Yang diuji di sini terutama penolakannya: skrip tidak boleh
// menghapus apa pun tanpa persetujuan jumlah akun, atau bila ada data tanpa label.
import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'

const id = n => `50000000-0000-4000-8000-00000000000${n}`
const akun = {
  admin: { id: id(1), email: 'admin@contoh.id', role: 'administrator', name: 'Administrator Sekolah' },
  kepsek: { id: id(2), email: 'kepsek@contoh.id', role: 'principal', name: 'Kepala Sekolah' },
  guruUji: { id: id(3), email: 'guru.uji@contoh.id', role: 'teacher', name: 'Data Contoh Guru' },
  waliUji: { id: id(4), email: 'wali.uji@contoh.id', role: 'parent', name: 'Data Contoh Wali' },
}
const tetap = 'admin@contoh.id, Kepsek@contoh.id'
let db, skrip

const jumlah = async (tabel, syarat = 'true') =>
  (await db.query(`select count(*)::int as n from ${tabel} where ${syarat}`)).rows[0].n

async function jalankan({ akunTetap = tetap, mode = '', setuju = '' } = {}) {
  await db.query(`select set_config('uji.akun_tetap', $1, false), set_config('uji.mode', $2, false),
    set_config('uji.setuju_hapus_akun', $3, false)`, [akunTetap, mode, setuju])
  return db.exec(skrip)
}

before(async () => {
  db = await replayMigrations()
  skrip = await readFile(new URL('../supabase/operasional/bersihkan-data-uji.sql', import.meta.url), 'utf8')
})
after(() => db?.close())

beforeEach(async () => {
  await db.exec('begin')
  for (const a of Object.values(akun)) {
    await db.query('insert into auth.users (id, email) values ($1, $2)', [a.id, a.email])
    await db.query('update public.profiles set role = $2, full_name = $3 where id = $1', [a.id, a.role, a.name])
  }
  await db.query("insert into public.profile_role_changes (profile_id, changed_by, old_role, new_role) values ($1, $2, 'pending', 'principal'), ($3, $2, 'pending', 'teacher')", [akun.kepsek.id, akun.admin.id, akun.guruUji.id])
  // Data dasar asli (diisi 30 Desember 2026) berdampingan dengan data dasar buatan UAT.
  await db.exec(`
    insert into public.school_settings (name) values ('SD Asli');
    insert into public.academic_years (name, starts_on, ends_on, is_active) values
      ('2026/2027', '2026-07-06', '2027-06-30', true), ('Data Contoh 2030', '2030-07-01', '2031-06-30', false);
    insert into public.semesters (academic_year_id, number, starts_on, ends_on, is_active)
      select id, 2, starts_on + 180, ends_on, true from public.academic_years;
    insert into public.school_classes (academic_year_id, name, grade, capacity)
      select id, 'Kelas 1', 1, 28 from public.academic_years;
    insert into public.school_classes (academic_year_id, name, grade, capacity)
      select id, 'Data Contoh Kelas', 1, 28 from public.academic_years where is_active;
    insert into public.subjects (code, name) values ('MTK', 'Matematika'), ('UJI', 'Data Contoh Mapel');`)
  await db.query("insert into public.teachers (code, name, profile_id, created_by) values ('G1', 'Data Contoh Guru', $1, $2)", [akun.guruUji.id, akun.admin.id])
  await db.query("insert into public.students (code, name, created_by) values ('S1', 'Data Contoh Murid', $1)", [akun.admin.id])
  await db.query("insert into public.security_audit_events (actor_id, action, target_profile_id) values ($1, 'login', null), ($2, 'login', null), ($1, 'sessions_revoked', $2)", [akun.admin.id, akun.guruUji.id])
  await db.exec('savepoint siap')
})
afterEach(() => db.exec('rollback'))

async function ditolakTanpaPerubahan(opsi, pesan) {
  await assert.rejects(jalankan(opsi), pesan)
  await db.exec('rollback to savepoint siap')
  assert.equal(await jumlah('auth.users'), 4)
  assert.equal(await jumlah('public.students'), 1)
}

test('tanpa mode, skrip hanya melaporkan dan tidak menghapus', async () => {
  await ditolakTanpaPerubahan({}, error => {
    assert.match(error.message, /PERIKSA SAJA/)
    assert.match(error.message, /2 akun/)
    assert.match(error.message, /guru\.uji@contoh\.id \(teacher\)/)
    assert.match(error.message, /students 1/)
    assert.doesNotMatch(error.message, /kepsek@contoh\.id \(/)
    return true
  })
})

test('mode hapus ditolak bila jumlah akun yang disetujui tidak cocok', async () => {
  await ditolakTanpaPerubahan({ mode: 'hapus' }, /disetujui/)
  await ditolakTanpaPerubahan({ mode: 'hapus', setuju: '1' }, /disetujui/)
  await ditolakTanpaPerubahan({ mode: 'hapus', setuju: 'dua' }, /disetujui/)
})

test('daftar akun tetap wajib diisi dan setiap emailnya harus ada', async () => {
  await ditolakTanpaPerubahan({ akunTetap: '' }, /akun_tetap/)
  await ditolakTanpaPerubahan({ akunTetap: 'admin@contoh.id, salah@contoh.id' }, /salah@contoh\.id/)
})

test('administrator yang tidak masuk daftar menghentikan skrip', async () => {
  await ditolakTanpaPerubahan({ akunTetap: 'kepsek@contoh.id', mode: 'hapus', setuju: '3' }, /[Aa]dministrator/)
})

test('murid, guru, atau akun tanpa label Data Contoh menghentikan skrip', async () => {
  const setuju = { mode: 'hapus', setuju: '2' }
  for (const ubah of [
    "update public.students set name = 'Tanpa Label'",
    "update public.teachers set name = 'Tanpa Label'",
    `update public.profiles set full_name = 'Tanpa Label' where id = '${akun.waliUji.id}'`,
  ]) {
    await db.exec(ubah)
    await assert.rejects(jalankan(setuju), error => {
      assert.match(error.message, /Data Contoh/)
      // Nama orang tidak boleh ikut masuk log database.
      assert.doesNotMatch(error.message, /Tanpa Label/)
      return true
    })
    await db.exec('rollback to savepoint siap')
  }
})

test('tabel yang belum dikenal skrip menghentikan pembersihan', async () => {
  await db.exec('create table public.tabel_baru (id int)')
  await assert.rejects(jalankan({ mode: 'hapus', setuju: '2' }), /tabel_baru/)
})

test('mode hapus menyisakan akun tetap, data bawaan, dan jejak auditnya', async () => {
  const bawaan = ['document_categories', 'grading_settings', 'habit_catalog', 'retention_policies', 'teacher_attendance_status_types']
  const sebelum = await Promise.all(bawaan.map(t => jumlah(`public.${t}`)))
  await jalankan({ mode: 'hapus', setuju: '2' })

  const { rows } = await db.query('select id from auth.users order by id')
  assert.deepEqual(rows.map(r => r.id), [akun.admin.id, akun.kepsek.id])
  assert.equal(await jumlah('public.profiles'), 2)
  for (const t of ['students', 'teachers', 'notifications']) {
    assert.equal(await jumlah(`public.${t}`), 0, t)
  }
  assert.deepEqual(await Promise.all(bawaan.map(t => jumlah(`public.${t}`))), sebelum)
  assert.equal(await jumlah('public.profile_role_changes'), 1)
  assert.equal(await jumlah('public.security_audit_events'), 1)
})

test('data dasar asli bertahan, yang berlabel Data Contoh terhapus', async () => {
  await jalankan({ mode: 'hapus', setuju: '2' })
  const nama = async t => (await db.query(`select name from public.${t} order by name`)).rows.map(x => x.name)
  assert.deepEqual(await nama('school_settings'), ['SD Asli'])
  assert.deepEqual(await nama('academic_years'), ['2026/2027'])
  assert.deepEqual(await nama('school_classes'), ['Kelas 1'])
  assert.deepEqual(await nama('subjects'), ['Matematika'])
  assert.equal(await jumlah('public.semesters'), 1)
})

test('laporan menyebut data dasar yang dihapus dan yang bertahan', async () => {
  await ditolakTanpaPerubahan({}, error => {
    assert.match(error.message, /bertahan: 1 tahun ajaran, 1 semester, 1 mata pelajaran, 1 kelas/)
    assert.match(error.message, /dihapus: 1 tahun ajaran, 1 semester, 1 mata pelajaran, 2 kelas/)
    return true
  })
})

test('data dasar asli yang masih berubah akibat UAT menghentikan skrip', async () => {
  const setuju = { mode: 'hapus', setuju: '2' }
  for (const [ubah, pesan] of [
    ["update public.school_settings set name = 'Data Contoh Sekolah'", /[Ii]dentitas sekolah/],
    ["update public.academic_years set is_active = false where name = '2026/2027'", /tahun ajaran/],
    ["update public.semesters set is_active = false", /semester/],
  ]) {
    await db.exec(ubah)
    await assert.rejects(jalankan(setuju), pesan)
    await db.exec('rollback to savepoint siap')
  }
})

test('sesudah dibersihkan, menjalankan ulang tidak menghapus akun tetap', async () => {
  await jalankan({ mode: 'hapus', setuju: '2' })
  await jalankan({ mode: 'hapus', setuju: '0' })
  assert.equal(await jumlah('auth.users'), 2)
})
