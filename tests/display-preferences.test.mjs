import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDisplayPreferences } from '../src/features/device/display-preferences.ts'

const bawaan = { textSize: 'normal', lessMotion: false }

test('pilihan tampilan yang rusak atau asing kembali ke bawaan', () => {
  for (const raw of [null, '', '{bukan json', '[]', '"teks"', '5', '{"textSize":"raksasa","lessMotion":"ya"}']) {
    assert.deepEqual(parseDisplayPreferences(raw), bawaan, String(raw))
  }
})

test('pilihan yang sah dipertahankan satu per satu', () => {
  assert.deepEqual(parseDisplayPreferences('{"textSize":"besar"}'), { textSize: 'besar', lessMotion: false })
  assert.deepEqual(parseDisplayPreferences('{"lessMotion":true,"lain":1}'), { textSize: 'normal', lessMotion: true })
})
