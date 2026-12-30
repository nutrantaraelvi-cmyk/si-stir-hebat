// Impor murid dan kelasnya dari file CSV (kolom: kode, nama, kelas).
// Tanpa --jalankan hanya memeriksa file. Lihat docs/IMPOR_MURID.md.
import { readFileSync } from 'node:fs'
import { connectAdmin, findActor, listAllUsers } from './lib/admin-client.mjs'
import { parseStudentsCsv } from './lib/student-csv.mjs'

const args = process.argv.slice(2)
const inputPath = args.find((arg) => !arg.startsWith('--'))
const adminEmail = args.find((arg) => arg.startsWith('--admin='))?.slice('--admin='.length).toLowerCase()

function report(problems) {
  problems.forEach((item) => console.error(`  Baris ${item.line}: ${item.message}`))
  throw new Error(`${problems.length} hal perlu diperbaiki dulu. Tidak ada murid yang disimpan.`)
}

function readRows() {
  if (!inputPath) throw new Error('sebutkan file CSV, contoh: npm run murid:impor -- murid.csv')
  let text
  try {
    text = readFileSync(inputPath, 'utf8')
  } catch (error) {
    throw new Error(`file ${inputPath} tidak bisa dibaca`, { cause: error })
  }
  const { rows, errors } = parseStudentsCsv(text)
  if (errors.length) report(errors)
  if (!rows.length) throw new Error('file tidak berisi murid')
  return rows
}

async function main() {
  const rows = readRows()
  const perClass = rows.reduce((acc, row) => ({ ...acc, [row.class]: (acc[row.class] ?? 0) + 1 }), {})
  console.log(`File benar: ${rows.length} murid (${Object.entries(perClass).map(([name, n]) => `${name}: ${n}`).join(', ')}).`)
  if (!args.includes('--jalankan')) {
    console.log('Ini baru pemeriksaan file. Tambahkan --jalankan untuk menyimpannya.')
    return
  }

  const client = connectAdmin('docs/IMPOR_MURID.md')
  const actor = await findActor(client, await listAllUsers(client), adminEmail)
  const { data, error } = await client.rpc('import_students', { actor: actor.id, entries: rows })
  if (error?.code === '55000') throw new Error('belum ada tahun ajaran aktif. Isi data dasar sekolah dulu.')
  if (error) throw new Error(`belum bisa dipastikan tersimpan: ${error.message}. Perintah ini aman dijalankan ulang.`)
  if (!data.saved) report(data.problems)
  console.log(`Selesai: ${data.created} murid baru, ${data.enrolled} masuk kelas, ${data.unchanged} sudah ada sebelumnya.`)
}

main().catch((error) => {
  console.error(`Gagal: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
