// Buat banyak akun sekaligus dari file CSV (kolom: email, nama, peran).
// Tanpa --jalankan hanya memeriksa file. Lihat docs/BUAT_AKUN_MASSAL.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { createCsv } from '../src/utils/csv.ts'
import { ROLE_LABELS, generatePassword, parseAccountsCsv } from './lib/bulk-accounts.mjs'

const args = process.argv.slice(2)
const inputPath = args.find((arg) => !arg.startsWith('--'))
const shouldRun = args.includes('--jalankan')
const adminEmail = args.find((arg) => arg.startsWith('--admin='))?.slice('--admin='.length).toLowerCase()

function fail(message) {
  console.error(`Gagal: ${message}`)
  process.exit(1)
}

function readRows() {
  if (!inputPath) fail('sebutkan file CSV, contoh: npm run akun:buat -- akun.csv')
  let text
  try {
    text = readFileSync(inputPath, 'utf8')
  } catch {
    fail(`file ${inputPath} tidak bisa dibaca`)
  }
  const { rows, errors } = parseAccountsCsv(text)
  errors.forEach((error) => console.error(`  Baris ${error.line}: ${error.message}`))
  if (errors.length) fail(`${errors.length} baris perlu diperbaiki dulu. Tidak ada akun yang dibuat.`)
  if (!rows.length) fail('file tidak berisi akun')
  return rows
}

function connect() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) fail('VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY harus diisi (lihat docs/BUAT_AKUN_MASSAL.md)')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function listAllUsers(client) {
  const collect = async (page, acc) => {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) fail(`tidak bisa membaca daftar akun: ${error.message}`)
    const next = [...acc, ...data.users]
    return data.users.length < 1000 ? next : collect(page + 1, next)
  }
  return collect(1, [])
}

async function findActor(client, users) {
  const { data, error } = await client.from('profiles').select('id').eq('role', 'administrator')
  if (error) fail(`tidak bisa membaca administrator: ${error.message}`)
  const adminIds = new Set(data.map((row) => row.id))
  const candidates = users.filter((user) => adminIds.has(user.id))
  const chosen = adminEmail ? candidates.filter((user) => user.email?.toLowerCase() === adminEmail) : candidates
  if (chosen.length !== 1) {
    fail(adminEmail
      ? `${adminEmail} bukan administrator`
      : 'ada lebih dari satu administrator (atau tidak ada); tambahkan --admin=email-admin@contoh.id')
  }
  return chosen[0]
}

async function createOne(client, actorId, row) {
  const password = generatePassword()
  const { data, error } = await client.auth.admin.createUser({
    email: row.email,
    password,
    email_confirm: true,
    user_metadata: { full_name: row.fullName },
  })
  if (error) return { ...row, password: '', status: `gagal: ${error.message}` }

  const userId = data.user.id
  const profile = await client.from('profiles')
    .update({ full_name: row.fullName, role: row.role })
    .eq('id', userId).eq('role', 'pending').select('id').single()
  const audit = profile.error ? profile : await client.from('profile_role_changes')
    .insert({ profile_id: userId, changed_by: actorId, old_role: 'pending', new_role: row.role })

  if (profile.error || audit.error) {
    await client.auth.admin.deleteUser(userId)
    return { ...row, password: '', status: `gagal: ${(profile.error ?? audit.error).message}` }
  }
  return { ...row, password, status: 'dibuat' }
}

function writeResults(results) {
  const outputPath = join(dirname(inputPath), `${basename(inputPath, extname(inputPath))}-hasil.csv`)
  const csv = createCsv(
    ['email', 'nama', 'peran', 'kata sandi awal', 'status'],
    results.map((r) => [r.email, r.fullName, ROLE_LABELS[r.role], r.password, r.status]),
  )
  writeFileSync(outputPath, csv, { encoding: 'utf8', mode: 0o600 })
  return outputPath
}

async function main() {
  const rows = readRows()
  const counts = rows.reduce((acc, row) => ({ ...acc, [ROLE_LABELS[row.role]]: (acc[ROLE_LABELS[row.role]] ?? 0) + 1 }), {})
  console.log(`File benar: ${rows.length} akun (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}).`)
  if (!shouldRun) {
    console.log('Ini baru pemeriksaan. Tambahkan --jalankan untuk membuat akunnya.')
    return
  }

  const client = connect()
  const users = await listAllUsers(client)
  const actor = await findActor(client, users)
  const existing = new Set(users.map((user) => user.email?.toLowerCase()))

  const results = []
  for (const row of rows) {
    const result = existing.has(row.email)
      ? { ...row, password: '', status: 'dilewati: email sudah terdaftar' }
      : await createOne(client, actor.id, row)
    results.push(result)
    console.log(`  ${result.email}: ${result.status}`)
  }

  const created = results.filter((r) => r.status === 'dibuat').length
  const outputPath = writeResults(results)
  console.log(`\nSelesai: ${created} dari ${rows.length} akun dibuat.`)
  console.log(`Kata sandi awal ada di ${outputPath}. Bagikan ke tiap orang, lalu HAPUS file itu.`)
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))
