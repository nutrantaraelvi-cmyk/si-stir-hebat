import test from 'node:test'
import assert from 'node:assert/strict'
import { earliestEntryDate, isLateEntry, validateEntryDate } from '../src/utils/late-entry.ts'

// 1 Januari 2027 pukul 00.30 WITA, masih 31 Desember menurut UTC.
const now = new Date('2026-12-31T16:30:00Z')

test('batas susulan dihitung dari hari sekolah WITA, juga melewati pergantian tahun', () => {
  assert.equal(earliestEntryDate(now), '2026-12-29')
  assert.equal(isLateEntry('2027-01-01', now), false)
  assert.equal(isLateEntry('2026-12-31', now), true)
})

test('alasan hanya wajib untuk susulan, dan tanggal di luar batas ditolak', () => {
  assert.equal(validateEntryDate('2027-01-01', '', now), '')
  assert.equal(validateEntryDate('2026-12-29', 'Internet mati', now), '')
  for (const reason of ['', '  abcd  ', 'x'.repeat(301)]) assert.match(validateEntryDate('2026-12-31', reason, now), /alasan/)
  for (const day of ['2026-12-28', '2027-01-02', '']) assert.match(validateEntryDate(day, 'Internet mati', now), /3 hari/)
})
