import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deletionRequestErrorMessage, isDeletionSubjectType, validateDecisionNote, validateDeletionRequest, validateExecutionNote,
} from '../src/features/deletion-requests/api.ts'

test('permintaan penghapusan divalidasi sesuai batas database', () => {
  const valid = { requesterName: 'Data Contoh Pemohon', subjectType: 'student', subjectDescription: 'Data Contoh murid pindah', reason: 'Data Contoh alasan' }
  assert.equal(validateDeletionRequest(valid), '')
  assert.match(validateDeletionRequest({ ...valid, requesterName: '  ' }), /pemohon/i)
  assert.match(validateDeletionRequest({ ...valid, requesterName: 'x'.repeat(161) }), /160/)
  assert.match(validateDeletionRequest({ ...valid, subjectType: 'guardian' }), /jenis data/i)
  assert.match(validateDeletionRequest({ ...valid, subjectDescription: '' }), /data yang diminta/i)
  assert.match(validateDeletionRequest({ ...valid, subjectDescription: 'x'.repeat(1001) }), /1000/)
  assert.match(validateDeletionRequest({ ...valid, reason: ' ' }), /alasan/i)
  assert.match(validateDeletionRequest({ ...valid, reason: 'x'.repeat(2001) }), /2000/)
  assert.equal(isDeletionSubjectType('parent'), true)
  assert.equal(isDeletionSubjectType('toString'), false)
})

test('catatan keputusan dan pelaksanaan wajib 3 sampai 2000 karakter', () => {
  assert.equal(validateDecisionNote('Disetujui sesuai surat wali'), '')
  assert.match(validateDecisionNote(' ok '), /3 karakter/)
  assert.match(validateDecisionNote('x'.repeat(2001)), /2000/)
  assert.equal(validateExecutionNote('Data sudah dihapus dari arsip'), '')
  assert.match(validateExecutionNote(''), /3 karakter/)
})

test('kode galat RPC diterjemahkan tanpa membocorkan pesan server', () => {
  assert.match(deletionRequestErrorMessage({ code: '40001' }), /sudah berubah/)
  assert.match(deletionRequestErrorMessage({ code: '42501' }), /tidak dapat/)
  assert.match(deletionRequestErrorMessage({ code: '22023' }), /belum sesuai/)
  assert.doesNotMatch(deletionRequestErrorMessage({ code: 'XX000', message: 'relation secret' }), /secret/)
  assert.equal(deletionRequestErrorMessage(new Error('Pesan lokal')), 'Pesan lokal')
})
