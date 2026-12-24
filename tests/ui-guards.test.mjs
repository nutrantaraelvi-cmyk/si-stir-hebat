import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('setiap menu navigasi punya ikon untuk ponsel', async () => {
  const header = await read('src/app/Header.tsx')
  const icons = header.match(/const NAV_ICONS[^{]*\{([\s\S]*?)\n\}/)[1]
  const routes = [...header.matchAll(/\{ to: '([^']+)', label:/g)].map(match => match[1])
  assert.ok(routes.length > 20)
  assert.deepEqual(routes.filter(route => !icons.includes(`'${route}':`)), [])
})

// Tailwind v4 memindai semua berkas teks repo. Contoh kelas di dokumen skill
// pernah menambah sekitar 19 KB CSS yang tidak dipakai aplikasi.
test('dokumen skill agen tidak ikut dipindai Tailwind', async () => {
  const css = await read('src/styles/tailwind.css')
  for (const folder of ['.agents', '.claude', '.qoder']) assert.ok(css.includes(`@source not "../../${folder}";`), folder)
})
