// Huruf dilayani dari domain sendiri, sehingga alamat IP pengunjung tidak dikirim ke
// Google dan huruf tetap tampil saat koneksi putus.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { isOfflineAsset } from '../scripts/lib/offline-assets.ts'

const root = new URL('../', import.meta.url)
const read = path => readFileSync(new URL(path, root), 'utf8')

test('halaman, header, dan service worker tidak menghubungi penyedia huruf luar', () => {
  for (const path of ['index.html', 'public/_headers', 'vercel.json', 'public/sw.js', 'src/styles/fonts.css', 'src/styles/tokens.css']) {
    assert.doesNotMatch(read(path), /fonts\.(?:googleapis|gstatic)\.com/, path)
  }
})

test('setiap ketebalan Poppins yang dipakai tampilan tersedia sebagai woff2', () => {
  const css = read('src/styles/fonts.css')
  const faces = [...css.matchAll(/@font-face\s*{([^}]+)}/g)].map(([, body]) => ({
    weight: Number(body.match(/font-weight:\s*(\d+)/)?.[1]),
    file: body.match(/url\(['"]?([^'")]+)/)?.[1],
    body,
  }))
  assert.deepEqual(faces.map(face => face.weight), [400, 500, 600, 700, 800])
  for (const { file, body } of faces) {
    assert.match(body, /font-family:\s*'Poppins'/)
    assert.match(body, /font-display:\s*swap/)
    const url = new URL(file, new URL('src/styles/', root))
    assert.ok(existsSync(url), `${file} tidak ada`)
    assert.equal(readFileSync(url).subarray(0, 4).toString('latin1'), 'wOF2', `${file} bukan woff2`)
  }
  assert.match(read('src/main.tsx'), /import '\.\/styles\/fonts\.css'/)
})

test('huruf tampilan ikut disimpan untuk offline, pembuat PDF dan pembaca Excel tidak', () => {
  for (const name of ['assets/Jurnal-1.js', 'assets/Jurnal-1.css', 'assets/poppins-latin-400-normal-1.woff2']) assert.ok(isOfflineAsset(name), name)
  for (const name of ['assets/pdf-fonts-1.js', 'assets/pdf-engine-1.js', 'assets/xlsx-1.js', 'index.html', 'assets/logo-1.png']) assert.ok(!isOfflineAsset(name), name)
})
