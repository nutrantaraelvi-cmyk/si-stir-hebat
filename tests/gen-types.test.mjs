import assert from 'node:assert/strict'
import test from 'node:test'
import { bandingkanTipe, normalisasiTipe, argumenGenTypes } from '../scripts/lib/types-file.mjs'

test('normalisasi menyamakan akhir baris CRLF dan spasi di ujung berkas', () => {
  assert.equal(normalisasiTipe('a\r\nb\r\n\r\n  '), 'a\nb\n')
  assert.equal(normalisasiTipe('a\nb'), 'a\nb\n')
})

test('berkas yang hanya beda akhir baris dianggap sama', () => {
  assert.deepEqual(bandingkanTipe('export type A = 1\r\n', 'export type A = 1\n'), { sama: true, baris: null })
})

test('perbedaan isi melaporkan nomor baris pertama yang berbeda', () => {
  const lama = 'a\nb\nc\n'
  const baru = 'a\nB\nc\n'
  assert.deepEqual(bandingkanTipe(lama, baru), { sama: false, baris: 2 })
})

test('baris tambahan di akhir terdeteksi', () => {
  assert.deepEqual(bandingkanTipe('a\n', 'a\nb\n'), { sama: false, baris: 2 })
})

test('berkas tersimpan yang belum ada dianggap berbeda sejak baris 1', () => {
  assert.deepEqual(bandingkanTipe(null, 'a\n'), { sama: false, baris: 1 })
})

test('argumen gen types: lokal secara default, --remote untuk proyek ter-link', () => {
  assert.deepEqual(argumenGenTypes({ remote: false }), ['supabase', 'gen', 'types', '--lang', 'typescript', '--schema', 'public'])
  assert.deepEqual(argumenGenTypes({ remote: true }).slice(-1), ['--remote'])
})
