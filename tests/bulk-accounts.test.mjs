import test from 'node:test'
import assert from 'node:assert/strict'
import { generatePassword, parseAccountsCsv, toRole } from '../scripts/lib/bulk-accounts.mjs'

test('role names in Indonesian map to database roles', () => {
  assert.equal(toRole('Guru'), 'teacher')
  assert.equal(toRole(' kepala sekolah '), 'principal')
  assert.equal(toRole('kepsek'), 'principal')
  assert.equal(toRole('siswa'), 'student')
  assert.equal(toRole('Wali'), 'parent')
  assert.equal(toRole('orang tua'), 'parent')
  assert.equal(toRole('administrator'), null)
  assert.equal(toRole(''), null)
})

test('parses a simple CSV with header, quotes, BOM and blank lines', () => {
  const text = '\uFEFFemail,nama,peran\r\nbudi@contoh.id,"Budi, S.Pd",guru\r\n\r\nani@contoh.id,Ani,siswa\n'
  const { rows, errors } = parseAccountsCsv(text)
  assert.deepEqual(errors, [])
  assert.deepEqual(rows, [
    { line: 2, email: 'budi@contoh.id', fullName: 'Budi, S.Pd', role: 'teacher' },
    { line: 4, email: 'ani@contoh.id', fullName: 'Ani', role: 'student' },
  ])
})

test('accepts semicolon separator used by Indonesian Excel and lowercases email', () => {
  const { rows, errors } = parseAccountsCsv('Email;Nama;Peran\nSiti@Contoh.ID;Siti;wali\n')
  assert.deepEqual(errors, [])
  assert.deepEqual(rows, [{ line: 2, email: 'siti@contoh.id', fullName: 'Siti', role: 'parent' }])
})

test('reports invalid email, unknown role, empty name and duplicates by line', () => {
  const text = [
    'email,nama,peran',
    'bukan-email,Ali,guru',
    'a@contoh.id,,guru',
    'b@contoh.id,Bima,admin',
    'c@contoh.id,Cici,guru',
    'C@contoh.id,Cici lagi,guru',
  ].join('\n')
  const { rows, errors } = parseAccountsCsv(text)
  assert.equal(rows.length, 1)
  assert.deepEqual(errors.map((e) => e.line), [2, 3, 4, 6])
})

test('rejects a file without the required columns', () => {
  const { rows, errors } = parseAccountsCsv('nama,kelas\nAli,1A\n')
  assert.equal(rows.length, 0)
  assert.match(errors[0].message, /email, nama, peran/)
})

test('rejects names longer than 120 characters', () => {
  const { errors } = parseAccountsCsv(`email,nama,peran\na@contoh.id,${'x'.repeat(121)},guru\n`)
  assert.equal(errors.length, 1)
})

test('generated passwords are long, unique and avoid look-alike characters', () => {
  const seen = new Set()
  for (let i = 0; i < 200; i += 1) {
    const password = generatePassword()
    assert.equal(password.length, 12)
    assert.doesNotMatch(password, /[0O1lI]/)
    seen.add(password)
  }
  assert.equal(seen.size, 200)
})
