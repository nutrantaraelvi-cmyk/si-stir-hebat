import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { cacheKueri } from '../src/lib/api/cache.ts'
import { fetchOwnRole } from '../src/lib/api/own-role.ts'

/** Klien tiruan: setiap pembacaan mengambil jawaban berikutnya (jawaban terakhir berulang). */
function klien(...jawaban) {
  const dibaca = []
  const client = {
    from: tabel => ({
      select: kolom => ({
        eq: (_nama, userId) => ({
          maybeSingle: async () => {
            dibaca.push(`${tabel}.${kolom}:${userId}`)
            return jawaban[Math.min(dibaca.length, jawaban.length) - 1]
          },
        }),
      }),
    }),
  }
  return { client, dibaca }
}
const peran = role => ({ data: { role }, error: null, status: 200 })

beforeEach(() => cacheKueri.kosongkan())

test('header dan halaman yang meminta peran bersamaan memakai satu kueri', async () => {
  const { client, dibaca } = klien(peran('teacher'))
  assert.deepEqual(await Promise.all([fetchOwnRole(client, 'u1'), fetchOwnRole(client, 'u1')]), ['teacher', 'teacher'])
  assert.equal(await fetchOwnRole(client, 'u1'), 'teacher')
  assert.deepEqual(dibaca, ['profiles.role:u1'])
})

test('peran akun lain tidak pernah dipakai bersama', async () => {
  const { client, dibaca } = klien(peran('teacher'), peran('parent'))
  assert.equal(await fetchOwnRole(client, 'u1'), 'teacher')
  assert.equal(await fetchOwnRole(client, 'u2'), 'parent')
  assert.equal(dibaca.length, 2)
})

test('akun yang baru disetujui langsung mendapat perannya: pending tidak disimpan', async () => {
  const { client } = klien(peran('pending'), { data: null, error: null, status: 200 }, peran('student'))
  assert.equal(await fetchOwnRole(client, 'u1'), 'pending')
  assert.equal(await fetchOwnRole(client, 'u1'), 'pending')
  assert.equal(await fetchOwnRole(client, 'u1'), 'student')
})

test('segarkan membaca ulang walau peran masih tersimpan', async () => {
  const { client } = klien(peran('teacher'), peran('principal'))
  assert.equal(await fetchOwnRole(client, 'u1'), 'teacher')
  assert.equal(await fetchOwnRole(client, 'u1', { segarkan: true }), 'principal')
  assert.equal(await fetchOwnRole(client, 'u1'), 'principal')
})

test('gangguan sementara dan penolakan akses bisa dibedakan, dan keduanya tidak disimpan', async () => {
  const { client } = klien(
    { data: null, error: { message: 'TypeError: Koneksi ditutup', details: '', hint: '', code: '' }, status: 0 },
    { data: null, error: { message: 'mfa_required', details: '', hint: '', code: '42501' }, status: 403 },
    peran('administrator'),
  )
  await assert.rejects(fetchOwnRole(client, 'u1'), { code: 'network', retryable: true })
  await assert.rejects(fetchOwnRole(client, 'u1'), { code: 'forbidden', retryable: false })
  assert.equal(await fetchOwnRole(client, 'u1'), 'administrator')
})
