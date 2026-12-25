import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openResults, resultsPath } from '../scripts/lib/account-results.mjs'

const guru = { email: 'budi@contoh.id', fullName: 'Data Contoh Guru', role: 'teacher', password: 'contoh-saja', status: 'dibuat' }

function inTempFolder(run) {
  const folder = mkdtempSync(join(tmpdir(), 'akun-hasil-'))
  try { run(folder) } finally { rmSync(folder, { recursive: true, force: true }) }
}

test('reset results never share a file with the initial passwords', () => {
  assert.equal(resultsPath(join('data', 'akun.csv'), false), join('data', 'akun-hasil.csv'))
  assert.equal(resultsPath(join('data', 'akun.csv'), true), join('data', 'akun-sandi-baru-hasil.csv'))
})

test('each password is on disk before the next account is touched', () => inTempFolder((folder) => {
  const path = join(folder, 'akun-hasil.csv')
  const results = openResults(path)
  assert.match(readFileSync(path, 'utf8'), /^\uFEFF"email","nama","peran","kata sandi","status"\r\n$/)
  results.add(guru)
  assert.match(readFileSync(path, 'utf8'), /"budi@contoh\.id","Data Contoh Guru","guru","contoh-saja","dibuat"\r\n$/)
  results.add({ ...guru, email: 'ani@contoh.id' })
  results.close()
  assert.equal(readFileSync(path, 'utf8').trim().split('\r\n').length, 3)
}))

test('an existing result file is kept, not overwritten', () => inTempFolder((folder) => {
  const path = join(folder, 'akun-hasil.csv')
  writeFileSync(path, 'kata sandi lama')
  assert.throws(() => openResults(path), /sudah ada/)
  assert.equal(readFileSync(path, 'utf8'), 'kata sandi lama')
}))
