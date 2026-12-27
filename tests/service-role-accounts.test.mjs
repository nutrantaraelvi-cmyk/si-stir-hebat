// Skrip operator scripts/buat-akun.mjs memakai service_role lewat PostgREST, jadi
// setiap permintaannya melewati pre-request 2FA sebelum menyentuh tabel. Kueri di
// sini meniru permintaan skrip itu dan resetPassword() di scripts/lib/bulk-accounts.mjs.
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'

const admin = '40000000-0000-4000-8000-000000000001'
const teacher = '40000000-0000-4000-8000-000000000002'
let db

// Urutan yang sama dengan PostgREST: ganti peran, pre-request, lalu kueri.
async function request(sql, params = []) {
  await db.exec('set role service_role')
  try {
    await db.query('select school_gate.check_request()')
    return (await db.query(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

before(async () => {
  db = await replayMigrations()
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ role: 'service_role' })])
  await db.query("select set_config('request.path', '/profiles', false)")
  await db.query('insert into auth.users (id) values ($1)', [admin])
  await db.query("update public.profiles set role = 'administrator' where id = $1", [admin])
})
after(() => db?.close())

beforeEach(async () => {
  await db.query('delete from public.profile_role_changes where profile_id = $1', [teacher])
  await db.query('delete from auth.users where id = $1', [teacher])
  await db.query('insert into auth.users (id) values ($1)', [teacher])
})

test('service_role melewati pre-request 2FA', async () => {
  assert.deepEqual(await request('select 1 as ok'), [{ ok: 1 }])
})

test('skrip menemukan administrator yang dicatat sebagai pelaku', async () => {
  const rows = await request('select id from public.profiles where role = $1', ['administrator'])
  assert.deepEqual(rows, [{ id: admin }])
})

test('skrip menetapkan nama dan peran akun baru yang masih pending', async () => {
  const rows = await request(
    "update public.profiles set full_name = $1, role = $2 where id = $3 and role = 'pending' returning id",
    ['Guru Data Contoh', 'teacher', teacher])
  assert.deepEqual(rows, [{ id: teacher }])
})

test('skrip mencatat riwayat perubahan peran', async () => {
  await request(
    "insert into public.profile_role_changes (profile_id, changed_by, old_role, new_role) values ($1, $2, 'pending', 'teacher')",
    [teacher, admin])
  const { rows } = await db.query('select changed_by, new_role from public.profile_role_changes where profile_id = $1', [teacher])
  assert.deepEqual(rows, [{ changed_by: admin, new_role: 'teacher' }])
})

test('--sandi-baru membaca peran dan nama untuk mencocokkan CSV', async () => {
  const rows = await request('select role, full_name from public.profiles where id = $1', [teacher])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].role, 'pending')
})
