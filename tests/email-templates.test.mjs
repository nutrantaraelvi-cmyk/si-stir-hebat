import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { render, templates } from '../scripts/build-email-templates.mjs'
import { SCHOOL } from '../src/config/school.ts'

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')

test('berkas di supabase/templates sama dengan hasil generator', async () => {
  for (const template of templates) {
    const file = (await read(`supabase/templates/${template.file}`)).replace(/\r\n/g, '\n')
    assert.equal(file, render(template), `${template.file} basi; jalankan node scripts/build-email-templates.mjs`)
  }
})

test('template tautan memakai ConfirmationURL; kode memakai Token', () => {
  for (const template of templates) {
    const html = render(template)
    if (template.key === 'template.reauthentication') assert.match(html, /\{\{ \.Token \}\}/)
    else if (template.key.startsWith('template.')) assert.match(html, /href="\{\{ \.ConfirmationURL \}\}"/, template.key)
  }
})

test('template tidak memakai metadata pengguna yang bisa diisi siapa pun', () => {
  for (const template of templates) {
    assert.doesNotMatch(render(template) + template.subject, /\.Data\b/, template.key)
  }
})

test('setiap email menyebut sekolah, berbahasa Indonesia, dan mengingatkan soal kode', () => {
  for (const template of templates) {
    const html = render(template)
    assert.match(html, /<html lang="id">/)
    assert.ok(html.includes(SCHOOL.name) && html.includes(SCHOOL.appName), template.key)
    assert.match(html, /tidak pernah meminta kata sandi/)
    assert.ok(template.subject.includes(SCHOOL.appName), template.key)
  }
})

test('config.toml lokal merujuk semua template dengan subjek yang sama', async () => {
  const config = await read('supabase/config.toml')
  for (const template of templates) {
    const section = config.split(`[auth.email.${template.key}]`)[1]?.split('\n[')[0]
    assert.ok(section, `bagian [auth.email.${template.key}] tidak ada`)
    assert.match(section, new RegExp(`content_path = "\\./supabase/templates/${template.file.replace('.', '\\.')}"`))
    assert.ok(section.includes(`subject = ${JSON.stringify(template.subject)}`), template.key)
  }
})
