import test from 'node:test'
import assert from 'node:assert/strict'
import { CODE_PATTERN, friendlyMfaError, needsSecondStep, normalizeCode, startEnrollment } from '../src/features/two-factor/api.ts'

const fakeClient = mfa => ({ auth: { mfa } })

test('kode 2FA hanya menerima 6 angka', () => {
  assert.equal(normalizeCode(' 12 34-567x'), '123456')
  assert.ok(CODE_PATTERN.test('012345'))
  assert.ok(!CODE_PATTERN.test('12345'))
})

test('langkah kedua diminta hanya untuk sesi aal1 pada akun ber-2FA', async () => {
  const level = (currentLevel, nextLevel) => fakeClient({ getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel, nextLevel }, error: null }) })
  assert.equal(await needsSecondStep(level('aal1', 'aal2')), true)
  assert.equal(await needsSecondStep(level('aal2', 'aal2')), false)
  assert.equal(await needsSecondStep(level('aal1', 'aal1')), false)
  await assert.rejects(needsSecondStep(fakeClient({ getAuthenticatorAssuranceLevel: async () => ({ data: null, error: new Error('x') }) })))
})

test('aktivasi menghapus faktor TOTP lama yang belum terverifikasi', async () => {
  const removed = []
  const client = fakeClient({
    listFactors: async () => ({ data: { all: [
      { id: 'lama', factor_type: 'totp', status: 'unverified' },
      { id: 'aktif', factor_type: 'totp', status: 'verified' },
    ], totp: [] }, error: null }),
    unenroll: async ({ factorId }) => { removed.push(factorId); return { error: null } },
    enroll: async () => ({ data: { id: 'baru', totp: { qr_code: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABC' } }, error: null }),
  })
  assert.deepEqual(await startEnrollment(client), { factorId: 'baru', qrCode: 'data:image/svg+xml;utf8,<svg/>', secret: 'ABC' })
  assert.deepEqual(removed, ['lama'])
})

test('pesan galat 2FA ramah dan tidak membocorkan detail', () => {
  assert.match(friendlyMfaError(new Error('Invalid TOTP code entered')), /Kode salah/)
  assert.match(friendlyMfaError(new Error('MFA enroll is disabled for TOTP')), /belum diaktifkan/)
  assert.match(friendlyMfaError('boom'), /Belum berhasil/)
})
