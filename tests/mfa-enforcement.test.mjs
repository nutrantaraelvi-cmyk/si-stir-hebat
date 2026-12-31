// Penegakan 2FA di database (migration 20261224090000_require_mfa_when_enrolled).
// PGlite tidak menjalankan PostgREST, jadi pre-request diuji dengan memanggil
// fungsinya langsung; policy restrictive diuji lewat kueri tabel biasa.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { replayMigrations } from '../scripts/lib/replay-migrations.mjs'

const ids = {
  enrolled: '30000000-0000-4000-8000-000000000001',
  plain: '30000000-0000-4000-8000-000000000002',
  unverified: '30000000-0000-4000-8000-000000000003',
}
const denied = { code: '42501' }
let db

async function as(id, aal, path = '/rest/v1/profiles') {
  await db.exec('reset role')
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? ''])
  await db.query("select set_config('request.jwt.claims', $1, false)", [id ? JSON.stringify({ sub: id, aal }) : ''])
  await db.query("select set_config('request.path', $1, false)", [path])
  await db.exec(id ? 'set role authenticated' : 'set role anon')
}

before(async () => {
  db = await replayMigrations()
  for (const [name, id] of Object.entries(ids)) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query("update public.profiles set role = 'teacher' where id = $1", [id])
    if (name === 'enrolled') await db.query("insert into auth.mfa_factors (user_id, status) values ($1, 'verified')", [id])
    if (name === 'unverified') await db.query("insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')", [id])
  }
})
after(() => db?.close())

test('akun ber-2FA dengan sesi aal1 ditolak membaca tabel', async () => {
  await as(ids.enrolled, 'aal1')
  const { rows } = await db.query('select id from public.profiles where id = $1', [ids.enrolled])
  assert.equal(rows.length, 0, 'policy restrictive menyembunyikan baris')
  await assert.rejects(db.query('select school_gate.check_request()'), denied)
})

test('akun ber-2FA dengan sesi aal2 membaca profilnya', async () => {
  await as(ids.enrolled, 'aal2')
  const { rows } = await db.query('select id from public.profiles where id = $1', [ids.enrolled])
  assert.equal(rows.length, 1)
  await db.query('select school_gate.check_request()')
})

test('akun tanpa faktor terverifikasi tetap cukup aal1', async () => {
  for (const id of [ids.plain, ids.unverified]) {
    await as(id, 'aal1')
    const { rows } = await db.query('select id from public.profiles where id = $1', [id])
    assert.equal(rows.length, 1, id)
    await db.query('select school_gate.check_request()')
  }
})

test('audit login tetap bisa dicatat sebelum kode 2FA dimasukkan', async () => {
  await as(ids.enrolled, 'aal1', '/rpc/record_auth_event')
  await db.query('select school_gate.check_request()')
})

test('anon melewati gerbang MFA (RLS tetap berlaku)', async () => {
  await as(null, null)
  await db.query('select school_gate.check_request()')
})

test('policy MFA terpasang di semua tabel public ber-RLS dan storage.objects', async () => {
  await db.exec('reset role')
  const { rows } = await db.query(`
    select t.schemaname || '.' || t.tablename as name
    from pg_tables t
    where ((t.schemaname = 'public' and t.rowsecurity) or (t.schemaname = 'storage' and t.tablename = 'objects'))
      and not exists (
        select 1 from pg_policies p
        where p.schemaname = t.schemaname and p.tablename = t.tablename
          and p.policyname = 'zz_require_mfa_when_enrolled' and p.permissive = 'RESTRICTIVE'
      )`)
  assert.deepEqual(rows, [], 'tabel baru setelah migration MFA wajib menambah policy zz_require_mfa_when_enrolled sendiri')
})

