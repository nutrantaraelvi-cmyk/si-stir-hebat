import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { SCHOOL, documentTitle } from '../src/config/school.ts'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')
const attr = (html, selector) => html.match(new RegExp(`<meta ${selector} content="([^"]*)"`))?.[1]

test('index.html memakai identitas yang sama dengan src/config/school.ts', async () => {
  const html = await read('index.html')
  assert.equal(html.match(/<title>([^<]*)<\/title>/)?.[1], documentTitle)
  assert.equal(attr(html, 'name="description"'), SCHOOL.description)
  assert.equal(attr(html, 'name="theme-color"'), SCHOOL.brandColor)
  assert.equal(attr(html, 'property="og:title"'), documentTitle)
  assert.equal(attr(html, 'property="og:description"'), SCHOOL.description)
  assert.equal(attr(html, 'property="og:site_name"'), SCHOOL.appName)
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"\/>/)
  assert.match(html, /<link rel="icon" href="\/favicon\.svg"/)
})

test('manifest PWA sesuai identitas sekolah dan membuka dashboard', async () => {
  const manifest = JSON.parse(await read('public/manifest.webmanifest'))
  assert.equal(manifest.name, documentTitle)
  assert.equal(manifest.description, SCHOOL.description)
  assert.equal(manifest.theme_color, SCHOOL.brandColor)
  assert.equal(manifest.lang, 'id')
  assert.equal(manifest.start_url, '/dashboard')
  assert.ok(manifest.short_name.length <= 12, 'short_name muat di bawah ikon layar utama')
  for (const icon of manifest.icons) await read(`public${icon.src}`)
})

test('warna brand sama dengan token CSS', async () => {
  const tokens = await read('src/styles/tokens.css')
  assert.equal(tokens.match(/--brand:\s*(#[0-9a-fA-F]{6})/)?.[1].toLowerCase(), SCHOOL.brandColor)
})

async function* sourceFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir)
    if (entry.isDirectory()) yield* sourceFiles(path)
    else if (/\.(ts|tsx)$/.test(entry.name)) yield path
  }
}

test('nama sekolah dan aplikasi tidak ditulis langsung di komponen', async () => {
  const offenders = []
  for await (const file of sourceFiles(new URL('../src/', import.meta.url))) {
    const relative = file.pathname.split('/src/')[1]
    if (relative === 'config/school.ts') continue
    const code = (await readFile(file, 'utf8')).replace(/^\s*\/\/.*$/gm, '')
    if (/SDN 03|Wonosari|STIR HEBAT|STIR <strong>/i.test(code)) offenders.push(relative)
  }
  assert.deepEqual(offenders, [])
})
