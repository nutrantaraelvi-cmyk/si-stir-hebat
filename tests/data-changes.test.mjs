import test from 'node:test'
import assert from 'node:assert/strict'
import { dataChangeErrorMessage, isDataChangeField, validateDataChange, validateReview } from '../src/features/data-changes/api.ts'

test('pengajuan murid divalidasi sebelum dikirim', () => {
  assert.equal(validateDataChange('name', 'Data Contoh Nama', 'Sesuai akta lahir', 'Data Contoh'), '')
  assert.match(validateDataChange('alamat', 'x', 'alasan panjang'), /jenis data/)
  assert.match(validateDataChange('name', '   ', 'alasan panjang'), /data yang benar/)
  assert.match(validateDataChange('name', 'x'.repeat(121), 'alasan panjang'), /120/)
  assert.match(validateDataChange('other', 'x'.repeat(301), 'alasan panjang'), /300/)
  assert.match(validateDataChange('name', ' Data Contoh ', 'alasan panjang', 'Data Contoh'), /sama/)
  assert.match(validateDataChange('class', 'Kelas 2B', 'abc'), /5 huruf/)
  assert.match(validateDataChange('class', 'Kelas 2B', 'x'.repeat(501)), /500/)
  assert.equal(isDataChangeField('class'), true)
  assert.equal(isDataChangeField('toString'), false)
})

test('penolakan wajib bercatatan, persetujuan boleh tanpa catatan', () => {
  assert.equal(validateReview('approved', ''), '')
  assert.match(validateReview('rejected', 'ok'), /5 karakter/)
  assert.equal(validateReview('rejected', 'Data Contoh tidak sesuai'), '')
  assert.match(validateReview('approved', 'x'.repeat(501)), /500/)
})

test('kode galat RPC diterjemahkan tanpa membocorkan pesan server', () => {
  assert.match(dataChangeErrorMessage({ code: '23505', message: 'duplicate key' }), /masih ada pengajuan/i)
  assert.match(dataChangeErrorMessage({ code: '40001' }), /sudah berubah/)
  assert.match(dataChangeErrorMessage({ code: '42501' }), /tidak dapat/)
  assert.doesNotMatch(dataChangeErrorMessage({ code: 'XX000', message: 'relation secret' }), /secret/)
  assert.equal(dataChangeErrorMessage(new Error('Pesan lokal')), 'Pesan lokal')
})
