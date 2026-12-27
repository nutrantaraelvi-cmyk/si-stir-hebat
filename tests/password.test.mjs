import test from 'node:test'
import assert from 'node:assert/strict'
import { passwordChangeError, validateNewPassword } from '../src/lib/password.ts'

test('rejects empty and short passwords even when confirmation matches', () => {
  for (const password of ['', '1234567']) {
    assert.notEqual(validateNewPassword(password, password), '')
  }
})

test('requires an exact confirmation including surrounding spaces', () => {
  assert.notEqual(validateNewPassword('kata sandi baru', 'kata sandi lain'), '')
  assert.notEqual(validateNewPassword(' kata sandi ', 'kata sandi'), '')
})

test('accepts matching passwords at the minimum length and above', () => {
  for (const password of ['abc12345', 'Kata sandi panjang!']) {
    assert.equal(validateNewPassword(password, password), '')
  }
})

test('pesan gagal ganti kata sandi menyebut penyebabnya, bukan selalu tautan pemulihan', () => {
  for (const [failure, expected] of [
    [{ code: 'same_password' }, /harus berbeda/],
    [{ code: 'weak_password', name: 'AuthWeakPasswordError' }, /Pilih kata sandi lain/],
    [{ code: 'insufficient_aal' }, /Verifikasi dua langkah/],
    [{ code: undefined, name: 'AuthRetryableFetchError' }, /Koneksi/],
  ]) {
    assert.match(passwordChangeError(failure), expected)
    assert.doesNotMatch(passwordChangeError(failure), /tautan pemulihan/)
  }
  for (const failure of [{ code: 'session_not_found' }, { name: 'AuthSessionMissingError' }, { code: 'tidak_dikenal' }, {}]) {
    assert.match(passwordChangeError(failure), /tautan pemulihan baru/)
  }
})
