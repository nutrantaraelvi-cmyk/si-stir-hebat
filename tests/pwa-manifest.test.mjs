// Aplikasi harus bisa dipasang di Android, iPhone/iPad, Windows, macOS, dan ChromeOS.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'
import { SCHOOL } from '../src/config/school.ts'
import { canReadAnnouncements } from '../src/lib/announcements.ts'
import { canReadNotifications, canReadSchedules } from '../src/utils/permissions.ts'

const publik = path => new URL(`../public${path}`, import.meta.url)
const manifest = JSON.parse(await readFile(publik('/manifest.webmanifest'), 'utf8'))
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const merek = SCHOOL.brandColor.match(/[0-9a-f]{2}/gi).map(nilai => parseInt(nilai, 16))

/** Ukuran dan warna piksel pojok kiri atas. Di piksel pertama semua filter PNG sama dengan nilai aslinya. */
async function bacaPng(path) {
  const isi = await readFile(publik(path))
  assert.equal(isi.subarray(1, 4).toString(), 'PNG', path)
  const alfa = isi[25] === 6
  const potongan = []
  for (let posisi = 8; posisi < isi.length;) {
    const panjang = isi.readUInt32BE(posisi)
    if (isi.toString('latin1', posisi + 4, posisi + 8) === 'IDAT') potongan.push(isi.subarray(posisi + 8, posisi + 8 + panjang))
    posisi += panjang + 12
  }
  const piksel = inflateSync(Buffer.concat(potongan)).subarray(1, alfa ? 5 : 4)
  return { lebar: isi.readUInt32BE(16), tinggi: isi.readUInt32BE(20), pojok: [...piksel.subarray(0, 3)], buram: !alfa || piksel[3] === 255, ukuran: isi.length }
}

test('manifest punya ikon PNG 192 dan 512, biasa dan maskable', async () => {
  for (const purpose of ['any', 'maskable']) for (const sizes of ['192x192', '512x512']) {
    const ikon = manifest.icons.find(item => item.purpose === purpose && item.sizes === sizes && item.type === 'image/png')
    assert.ok(ikon, `${purpose} ${sizes}`)
    const png = await bacaPng(ikon.src)
    assert.equal(`${png.lebar}x${png.tinggi}`, sizes)
    assert.ok(png.ukuran < 60_000, `${ikon.src} terlalu besar: ${png.ukuran}`)
    // Android memotong ikon maskable menjadi lingkaran, jadi warnanya harus penuh sampai pojok.
    if (purpose === 'maskable') assert.deepEqual([png.pojok, png.buram], [merek, true])
  }
})

test('iPhone dan iPad mendapat ikon layar utama dan nama yang benar', async () => {
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"\/>/)
  assert.match(html, new RegExp(`<meta name="apple-mobile-web-app-title" content="${manifest.short_name}"/>`))
  const png = await bacaPng('/apple-touch-icon.png')
  assert.equal(`${png.lebar}x${png.tinggi}`, '180x180')
  // iOS mengisi bagian transparan dengan hitam.
  assert.deepEqual([png.pojok, png.buram], [merek, true])
})

test('halaman memakai seluruh layar dan nomor induk tidak dijadikan tautan telepon', () => {
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0, viewport-fit=cover"\/>/)
  // Perbesaran cubit tidak boleh dikunci.
  assert.doesNotMatch(html, /user-scalable|maximum-scale/)
  assert.match(html, /<meta name="format-detection" content="telephone=no"\/>/)
})

test('identitas aplikasi tetap sama bagi yang sudah memasang', () => {
  // Tanpa `id`, browser memakai start_url. Nilai lain akan dianggap aplikasi berbeda.
  assert.equal(manifest.id, '/dashboard')
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.background_color, SCHOOL.brandColor)
})

test('pintasan aplikasi hanya membuka halaman yang boleh dibaca semua peran', () => {
  const izin = { '/jadwal': canReadSchedules, '/pengumuman': canReadAnnouncements, '/notifikasi': canReadNotifications }
  assert.deepEqual(manifest.shortcuts.map(item => item.url).sort(), Object.keys(izin).sort())
  for (const { url, name } of manifest.shortcuts) {
    assert.ok(name)
    for (const peran of ['administrator', 'principal', 'teacher', 'student', 'parent']) assert.equal(izin[url](peran), true, `${peran} ${url}`)
  }
})

test('halaman menampilkan pesan muat dan bantuan sebelum JavaScript berjalan', () => {
  const akar = html.match(/<div id="root">([\s\S]*?)<\/div>/)?.[1] ?? ''
  assert.match(akar, /Memuat/)
  assert.match(akar, /perbarui (?:aplikasi )?browser/i)
  assert.match(akar, /<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/)
  // Regresi: <style> sebaris menggagalkan `npm run build` dari terminal yang memakai d:\ alih-alih D:\.
  assert.doesNotMatch(html.replace(/<!--[\s\S]*?-->/g, ''), /<style/i)
})
