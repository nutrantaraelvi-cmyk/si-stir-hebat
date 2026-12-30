// Buat banyak akun sekaligus dari file CSV (kolom: email, nama, peran), atau
// dengan --sandi-baru setel ulang kata sandi akun yang sudah ada.
// Tanpa --jalankan hanya memeriksa file. Lihat docs/BUAT_AKUN_MASSAL.md.
import { readFileSync } from 'node:fs'
import { connectAdmin, findActor, listAllUsers } from './lib/admin-client.mjs'
import { openResults, resultsPath } from './lib/account-results.mjs'
import { ROLE_LABELS, generatePassword, parseAccountsCsv, resetPassword } from './lib/bulk-accounts.mjs'

const args = process.argv.slice(2)
const inputPath = args.find((arg) => !arg.startsWith('--'))
const shouldRun = args.includes('--jalankan')
const resetMode = args.includes('--sandi-baru')
const doneStatus = resetMode ? 'kata sandi diganti' : 'dibuat'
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
  if (errors.length) fail(`${errors.length} baris perlu diperbaiki dulu. Tidak ada akun yang diubah.`)
  if (!rows.length) fail('file tidak berisi akun')
  return rows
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

async function handleRow(client, actor, user, row) {
  if (resetMode) return resetPassword(client, user, row)
  if (user) return { ...row, password: '', status: 'dilewati: email sudah terdaftar' }
  return createOne(client, actor.id, row)
}

async function handleRows(client, rows, outputPath) {
  const users = await listAllUsers(client)
  const actor = resetMode ? null : await findActor(client, users, adminEmail)
  const userByEmail = new Map(users.map((user) => [user.email?.toLowerCase(), user]))

  const output = openResults(outputPath)
  let done = 0
  for (const row of rows) {
    const result = await handleRow(client, actor, userByEmail.get(row.email), row)
    output.add(result)
    if (result.status === doneStatus) done += 1
    console.log(`  ${result.email}: ${result.status}`)
  }
  output.close()
  return done
}

async function main() {
  const rows = readRows()
  const counts = rows.reduce((acc, row) => ({ ...acc, [ROLE_LABELS[row.role]]: (acc[ROLE_LABELS[row.role]] ?? 0) + 1 }), {})
  console.log(`File benar: ${rows.length} akun (${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}).`)
  if (!shouldRun) {
    console.log(`Ini baru pemeriksaan. Tambahkan --jalankan untuk ${resetMode ? 'mengganti kata sandinya' : 'membuat akunnya'}.`)
    return
  }

  const outputPath = resultsPath(inputPath, resetMode)
  const done = await handleRows(connectAdmin('docs/BUAT_AKUN_MASSAL.md'), rows, outputPath)
  console.log(`\nSelesai: ${done} dari ${rows.length} akun ${doneStatus}.`)
  console.log(`Kata sandinya ada di ${outputPath}. Bagikan ke tiap orang, lalu HAPUS file itu.`)
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)))
