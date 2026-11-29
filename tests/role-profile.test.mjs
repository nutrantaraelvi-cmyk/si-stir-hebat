import test from 'node:test'
import assert from 'node:assert/strict'
import { initialsOf, isProfileRole, profileCopy, profileLinks, relationName, summarizeAttendance } from '../src/app/profile/role-profile.ts'

test('inisial avatar dari nama, lalu email, lalu tanda tanya', () => {
  assert.equal(initialsOf('Siti Nur Aisyah'), 'SA')
  assert.equal(initialsOf('  budi  '), 'BU')
  assert.equal(initialsOf('', 'guru.kelas@example.test'), 'GU')
  assert.equal(initialsOf(null, '@@'), '?')
})

test('peran tertunda atau asing tidak mendapat kartu atau pintasan', () => {
  assert.equal(isProfileRole('pending'), false)
  assert.equal(isProfileRole('staff'), false)
  assert.deepEqual(profileLinks('pending'), [])
  assert.deepEqual(profileLinks(undefined), [])
})

test('pintasan profil mengikuti fungsi izin tiap peran', () => {
  const paths = role => profileLinks(role).map(link => link.to)
  assert.deepEqual(paths('administrator'), ['/akun-sekolah', '/tautan-akun', '/perubahan-data', '/sekolah', '/audit'])
  assert.deepEqual(paths('principal'), ['/supervisi', '/modul-ajar', '/absensi-guru', '/audit'])
  assert.deepEqual(paths('teacher'), ['/jadwal', '/absensi-guru', '/jurnal', '/modul-ajar'])
  assert.deepEqual(paths('student'), ['/perubahan-data', '/jadwal', '/tugas', '/asesmen', '/absensi'])
  assert.deepEqual(paths('parent'), ['/ruang-orang-tua', '/laporan-ketidakhadiran', '/kebiasaan', '/komunikasi'])
  // Murid dan wali tidak pernah melihat tautan pengelolaan atau audit.
  assert.equal(paths('parent').includes('/perubahan-data'), false)
  for (const role of ['student', 'parent']) for (const path of ['/akun-sekolah', '/tautan-akun', '/audit', '/sekolah']) {
    assert.equal(paths(role).includes(path), false, `${role} tidak boleh mendapat ${path}`)
  }
})

test('setiap peran punya teks profil dan catatan perubahan data', () => {
  for (const role of ['administrator', 'principal', 'teacher', 'student', 'parent']) {
    const copy = profileCopy[role]
    assert.ok(copy.title && copy.lead && copy.changeNote, role)
  }
  assert.match(profileCopy.student.changeNote, /wali kelasmu/)
  assert.match(profileCopy.parent.changeNote, /Bapak\/Ibu/)
})

test('ringkasan kehadiran menghitung status dan catatan kosong', () => {
  assert.deepEqual(summarizeAttendance([
    { status: 'present' }, { status: 'present' }, { status: 'sick' }, { status: null }, { status: 'bukan-status' },
  ]), { total: 5, present: 2, sick: 1, excused: 0, absent: 0, unfilled: 2 })
  assert.deepEqual(summarizeAttendance(null), { total: 0, present: 0, sick: 0, excused: 0, absent: 0, unfilled: 0 })
})

test('nama relasi diterima sebagai objek atau larik', () => {
  assert.equal(relationName({ name: 'Kelas 1A' }), 'Kelas 1A')
  assert.equal(relationName([{ name: 'Matematika' }]), 'Matematika')
  assert.equal(relationName([]), null)
  assert.equal(relationName({ name: '  ' }), null)
  assert.equal(relationName('Kelas'), null)
})
