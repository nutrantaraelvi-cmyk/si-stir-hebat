import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'

const ids = {
  administrator: '30000000-0000-4000-8000-000000000001',
  principal: '30000000-0000-4000-8000-000000000002',
  teacher: '30000000-0000-4000-8000-000000000003',
  parent: '30000000-0000-4000-8000-000000000005',
}
let db

async function as(role) {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ids[role] ?? ''])
  await db.exec(role === 'anon' ? 'set role anon' : 'set role authenticated')
}
const denied = { code: '42501' }
const report = (message, path = '/akun', source = 'window') =>
  db.query('select public.report_client_error($1, $2, $3, $4)', [message, 'at x (y.js:1:1)', path, source])

before(async () => {
  db = await replayMigrations()
  for (const [role, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query('update public.profiles set role = $1 where id = $2', [role, id])
  }
})
after(() => db?.close())

test('akun masuk melaporkan galat; anon dan insert langsung ditolak', async () => {
  await as('teacher')
  await report('Tombol simpan rusak')
  await assert.rejects(db.query("insert into public.client_errors (message, source) values ('x', 'window')"), denied)
  await as('anon')
  await assert.rejects(report('anon'), denied)
  await db.exec('reset role')
  const { rows } = await db.query('select reporter_id, message, path, source from public.client_errors')
  assert.deepEqual(rows, [{ reporter_id: ids.teacher, message: 'Tombol simpan rusak', path: '/akun', source: 'window' }])
})

test('sumber tidak dikenal ditolak dan teks panjang dipotong server', async () => {
  await as('parent')
  await assert.rejects(report('x', '/', 'console'), { code: '22023' })
  await report('m'.repeat(2000), `/${'p'.repeat(500)}`)
  await db.exec('reset role')
  const { rows } = await db.query('select length(message) as m, length(path) as p from public.client_errors where reporter_id = $1', [ids.parent])
  assert.deepEqual(rows, [{ m: 500, p: 200 }])
})

test('hanya administrator yang membaca laporan galat', async () => {
  await as('administrator')
  const admin = await db.query('select count(*)::int as n from public.client_errors')
  assert.ok(admin.rows[0].n >= 1)
  for (const role of ['principal', 'teacher', 'parent']) {
    await as(role)
    const { rows } = await db.query('select count(*)::int as n from public.client_errors')
    assert.equal(rows[0].n, 0, role)
  }
})

test('laporan lebih dari 30 hari tidak terbaca walau belum ada laporan baru yang memicu penghapusan', async () => {
  await db.exec('reset role')
  await db.query("insert into public.client_errors (reporter_id, message, source, created_at) values ($1, 'kedaluwarsa', 'window', now() - interval '31 days')", [ids.parent])
  await as('administrator')
  const { rows } = await db.query("select count(*)::int as n from public.client_errors where message = 'kedaluwarsa'")
  assert.equal(rows[0].n, 0)
})

test('administrator ber-2FA dengan sesi aal1 tidak dapat membaca laporan galat', async () => {
  await db.exec('reset role')
  await db.query("insert into auth.mfa_factors (user_id, status) values ($1, 'verified')", [ids.administrator])
  try {
    await as('administrator')
    const { rows } = await db.query('select count(*)::int as n from public.client_errors')
    assert.equal(rows[0].n, 0)
  } finally {
    await db.exec('reset role')
    await db.query('delete from auth.mfa_factors where user_id = $1', [ids.administrator])
  }
})

test('pembatas laju menolak laporan ke-21 dalam 10 menit tanpa galat', async () => {
  await db.exec('reset role')
  await db.query('delete from public.client_errors')
  await as('teacher')
  for (let index = 0; index < 25; index += 1) await report(`galat ${index}`)
  await db.exec('reset role')
  const { rows } = await db.query('select count(*)::int as n from public.client_errors where reporter_id = $1', [ids.teacher])
  assert.equal(rows[0].n, 20)
})

test('laporan lebih dari 30 hari dihapus saat laporan baru masuk', async () => {
  await db.exec('reset role')
  await db.query("insert into public.client_errors (reporter_id, message, source, created_at) values ($1, 'lama', 'window', now() - interval '31 days')", [ids.parent])
  await as('parent')
  await report('baru')
  await db.exec('reset role')
  const { rows } = await db.query("select count(*)::int as n from public.client_errors where message = 'lama'")
  assert.equal(rows[0].n, 0)
})

test('pendaftaran menyimpan versi persetujuan privasi yang valid beserta waktunya', async () => {
  await db.exec('reset role')
  const valid = '30000000-0000-4000-8000-0000000000a1'
  const invalid = '30000000-0000-4000-8000-0000000000a2'
  const none = '30000000-0000-4000-8000-0000000000a3'
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [valid, { full_name: 'Wali Satu', requested_role: 'parent', privacy_consent_version: '2026-12-23' }])
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [invalid, { full_name: 'Wali Dua', privacy_consent_version: "'; drop table x; --" }])
  await db.query('insert into auth.users (id, raw_user_meta_data) values ($1, $2)', [none, { full_name: 'Wali Tiga' }])
  const { rows } = await db.query('select id, role, requested_role, privacy_consent_version, privacy_consent_at is not null as consented from public.profiles where id = any($1) order by id', [[valid, invalid, none]])
  assert.deepEqual(rows, [
    { id: valid, role: 'pending', requested_role: 'parent', privacy_consent_version: '2026-12-23', consented: true },
    { id: invalid, role: 'pending', requested_role: null, privacy_consent_version: null, consented: false },
    { id: none, role: 'pending', requested_role: null, privacy_consent_version: null, consented: false },
  ])
})

test('akun tidak dapat mengubah catatan persetujuannya sendiri', async () => {
  await as('parent')
  await assert.rejects(db.query("update public.profiles set privacy_consent_version = '2099-01-01' where id = $1", [ids.parent]), denied)
})
