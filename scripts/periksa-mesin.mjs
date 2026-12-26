// Memeriksa apakah komputer ini siap mengembangkan dan menguji aplikasi.
// Pemakaian: npm run periksa
// Isi .env.local hanya dipakai untuk menghubungi server dan tidak pernah ditampilkan.
import { lookup } from 'node:dns/promises'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { freemem } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const AKAR = resolve(import.meta.dirname, '..')
const PORT = { 5173: 'server dev', 5180: 'tes browser', 4180: 'npm run server' }

const baik = (nama, pesan) => ({ nama, hasil: 'baik', pesan })
const perhatian = (nama, pesan) => ({ nama, hasil: 'perhatian', pesan })
const masalah = (nama, pesan) => ({ nama, hasil: 'masalah', pesan })

export function periksaNode(versi, diminta) {
  if (Number.parseInt(versi, 10) === diminta) return baik('Node', `Versi ${versi}, sama dengan CI.`)
  return masalah('Node', `Versi ${versi}, sedangkan CI memakai Node ${diminta}. Hasil tes di sini bisa berbeda. Pasang Node ${diminta} dari https://nodejs.org, lalu buka terminal baru.`)
}

export function paketTidakCocok(kunci, versiTerpasang) {
  const { dependencies, devDependencies } = kunci.packages['']
  return Object.keys({ ...dependencies, ...devDependencies }).filter(nama => versiTerpasang(nama) !== kunci.packages[`node_modules/${nama}`]?.version)
}

function periksaPaket() {
  const bacaJson = jalur => JSON.parse(readFileSync(resolve(AKAR, jalur), 'utf8'))
  const salah = paketTidakCocok(bacaJson('package-lock.json'), nama => {
    try { return bacaJson(`node_modules/${nama}/package.json`).version } catch { return undefined }
  })
  if (!salah.length) return baik('Paket', 'Terpasang lengkap sesuai package-lock.json.')
  return masalah('Paket', `${salah.length} paket hilang atau beda versi (${salah.slice(0, 4).join(', ')}). Jalankan npm ci.`)
}

async function periksaBrowser() {
  if (!existsSync(resolve(AKAR, 'node_modules/@playwright/test'))) return masalah('Browser uji', 'Playwright belum terpasang. Jalankan npm ci.')
  const { chromium, webkit } = await import('@playwright/test')
  // Di Windows tes Chromium memakai Edge yang sudah ada.
  const perlu = process.platform === 'win32' ? { webkit } : { chromium, webkit }
  const hilang = Object.keys(perlu).filter(nama => !existsSync(perlu[nama].executablePath()))
  if (!hilang.length) return baik('Browser uji', 'Lengkap.')
  return perhatian('Browser uji', `${hilang.join(' dan ')} belum ada. Jalankan npx playwright install ${hilang.join(' ')}.`)
}

export async function periksaServer(config, { cari = lookup, ambil = fetch } = {}) {
  const nama = 'Server Supabase'
  if (!config) return masalah(nama, 'Alamat atau kunci publik belum diisi dengan benar. Salin .env.example menjadi .env.local, lalu isi dari dashboard Supabase.')
  try { await cari(new URL(config.url).hostname) } catch {
    const tersambung = await cari('supabase.com').then(() => true, () => false)
    if (!tersambung) return masalah(nama, 'Komputer ini tidak tersambung ke internet.')
    return masalah(nama, 'Internet tersambung, tetapi alamat project tidak ditemukan. Biasanya project sedang dijeda: buka project itu di dashboard Supabase, lalu pulihkan.')
  }
  try {
    const { status } = await ambil(new URL('/auth/v1/health', config.url), { headers: { apikey: config.key }, signal: AbortSignal.timeout(8000) })
    return status < 500 ? baik(nama, 'Menjawab.') : masalah(nama, `Ditemukan, tetapi menjawab galat (HTTP ${status}). Periksa status project di dashboard Supabase.`)
  } catch { return masalah(nama, 'Ditemukan, tetapi tidak menjawab dalam 8 detik. Periksa jaringan dan status project.') }
}

export function periksaMemori(kosong) {
  const gb = (kosong / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 })
  if (kosong >= 3e9) return baik('Memori', `${gb} GB kosong.`)
  return perhatian('Memori', `Hanya ${gb} GB kosong. Jangan jalankan build dan tes browser bersamaan, dan pakai --workers=2.`)
}

const bebas = port => new Promise(selesai => {
  const server = createServer().once('error', () => selesai(false))
  server.listen(port, '127.0.0.1', () => server.close(() => selesai(true)))
})

export async function periksaPort(daftar) {
  const dipakai = []
  for (const port of daftar) if (!await bebas(port)) dipakai.push(PORT[port] ? `${port} (${PORT[port]})` : port)
  return dipakai.length ? perhatian('Port', `Sedang dipakai program lain: ${dipakai.join(', ')}.`) : baik('Port', 'Semua port kerja bebas.')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const node = periksaNode(process.versions.node, Number.parseInt(readFileSync(resolve(AKAR, '.nvmrc'), 'utf8'), 10))
  // Diimpor di sini karena Node lama tidak bisa membaca .ts; pesan versinya tetap harus tampil.
  const pustaka = await import('../src/lib/config.ts').catch(() => null)
  const config = pustaka?.getPublicSupabaseConfig(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  const temuan = pustaka ? await Promise.all([
    node, periksaPaket(), periksaBrowser(), periksaServer(config), periksaMemori(freemem()), periksaPort(Object.keys(PORT).map(Number)),
  ]) : [node]
  for (const { nama, hasil, pesan } of temuan) console.log(`${hasil.toUpperCase().padEnd(9)}  ${nama}: ${pesan}`)
  if (temuan.some(({ hasil }) => hasil === 'masalah')) process.exitCode = 1
}
