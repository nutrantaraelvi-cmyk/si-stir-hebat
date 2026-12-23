// Menghasilkan tipe TypeScript skema public dari Supabase ke src/lib/database.types.ts.
//   node scripts/gen-types.mjs            tulis dari Supabase lokal (butuh `supabase start`)
//   node scripts/gen-types.mjs --remote   tulis dari proyek ter-link (hanya baca)
//   node scripts/gen-types.mjs --check    gagal bila berkas tersimpan beda dari hasil migration
// Rancangan: docs/KOMUNIKASI_LAYANAN.md bagian 3.1.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { argumenGenTypes, bandingkanTipe, normalisasiTipe } from './lib/types-file.mjs'

const target = fileURLToPath(new URL('../src/lib/database.types.ts', import.meta.url))
const flags = new Set(process.argv.slice(2))
const remote = flags.has('--remote')
const check = flags.has('--check')

function generate() {
  const result = spawnSync('npx', argumenGenTypes({ remote }), {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    shell: process.platform === 'win32',
  })
  if (result.error || result.status !== 0) {
    console.error('Gagal menjalankan supabase gen types.')
    console.error(remote ? 'Pastikan proyek ter-link aktif dan CLI sudah login.' : 'Pastikan Supabase lokal berjalan (npx supabase start).')
    if (result.stderr) console.error(result.stderr.trim().split('\n').slice(-5).join('\n'))
    process.exit(1)
  }
  if (!result.stdout.includes('export type Database')) {
    console.error('Keluaran supabase gen types tidak berisi "export type Database".')
    process.exit(1)
  }
  return normalisasiTipe(result.stdout)
}

const hasil = generate()

if (check) {
  const tersimpan = existsSync(target) ? readFileSync(target, 'utf8') : null
  const { sama, baris } = bandingkanTipe(tersimpan, hasil)
  if (!sama) {
    console.error(tersimpan === null
      ? 'src/lib/database.types.ts belum ada.'
      : `src/lib/database.types.ts tidak sesuai migration (beda mulai baris ${baris}).`)
    console.error('Jalankan `npm run types` dengan Supabase lokal lalu commit hasilnya.')
    process.exit(1)
  }
  console.log('Tipe database sesuai migration.')
} else {
  writeFileSync(target, hasil)
  console.log(`Tipe database ditulis ke src/lib/database.types.ts${remote ? ' (dari proyek ter-link)' : ''}.`)
}
