import test from 'node:test'
import assert from 'node:assert/strict'
import { personaFor, rolePersonas } from '../src/app/dashboard/role-persona.ts'

const roles = ['student', 'teacher', 'parent', 'principal', 'administrator']
const textOf = persona => [persona.lead, persona.spaceBody, persona.shortcuts.intro, persona.shortcuts.empty, persona.dayNote.school, persona.dayNote.holiday].join(' ')

test('kelima ruang peran punya karakter, lambang, dan sifat sendiri', () => {
  assert.deepEqual(Object.keys(rolePersonas).sort(), [...roles].sort())
  const icons = new Set(roles.map(role => rolePersonas[role].icon))
  const characters = new Set(roles.map(role => rolePersonas[role].character))
  assert.equal(icons.size, roles.length, 'lambang tidak boleh dipakai dua ruang')
  assert.equal(characters.size, roles.length)
  for (const role of roles) assert.equal(new Set(rolePersonas[role].traits).size, 3, `${role} butuh tiga sifat berbeda`)
})

test('murid disapa "kamu", orang dewasa tidak', () => {
  assert.match(textOf(rolePersonas.student), /\bkamu\b|-mu\b|mu\b/)
  assert.doesNotMatch(textOf(rolePersonas.student), /\bAnda\b/)
  for (const role of ['teacher', 'parent', 'principal', 'administrator']) {
    assert.doesNotMatch(textOf(rolePersonas[role]), /\bkamu\b|(belajar|akun|kelas|tugas)mu\b/, `${role} memakai bahasa formal`)
  }
})

test('orang tua dan kepala sekolah disapa Bapak/Ibu; orang tua menyebut anak "ananda"', () => {
  assert.match(textOf(rolePersonas.parent), /Bapak\/Ibu/)
  assert.match(textOf(rolePersonas.parent), /ananda/)
  assert.match(textOf(rolePersonas.principal), /Bapak\/Ibu/)
  assert.match(textOf(rolePersonas.teacher), /\bAnda\b/)
  assert.match(textOf(rolePersonas.administrator), /\bAnda\b/)
})

test('peran tak dikenal atau belum ditetapkan tidak mendapat persona', () => {
  assert.equal(personaFor(null), null)
  assert.equal(personaFor('pending'), null)
  assert.equal(personaFor('toString'), null)
  assert.equal(personaFor('teacher'), rolePersonas.teacher)
})

test('tiap ruang punya catatan hari sekolah dan hari libur yang berbeda', () => {
  for (const role of roles) {
    const { school, holiday } = rolePersonas[role].dayNote
    assert.ok(school.length > 20 && holiday.length > 20, role)
    assert.notEqual(school, holiday, role)
    assert.match(holiday, /libur|tidak ada kegiatan sekolah/i, role)
  }
})
