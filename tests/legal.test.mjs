import test from 'node:test'
import assert from 'node:assert/strict'
import { PRIVACY_CONSENT_VERSION, signupMetadata } from '../src/lib/legal.ts'

test('versi persetujuan berbentuk tanggal YYYY-MM-DD yang dicek database', () => {
  assert.match(PRIVACY_CONSENT_VERSION, /^\d{4}-\d{2}-\d{2}$/)
})

test('metadata pendaftaran membawa versi persetujuan dan peran yang diminta', () => {
  assert.deepEqual(signupMetadata('Budi', 'parent'), { full_name: 'Budi', requested_role: 'parent', privacy_consent_version: PRIVACY_CONSENT_VERSION })
})

test('administrator tidak dapat diminta lewat pendaftaran mandiri', () => {
  assert.deepEqual(signupMetadata('Ani', 'administrator'), { full_name: 'Ani', privacy_consent_version: PRIVACY_CONSENT_VERSION })
})
