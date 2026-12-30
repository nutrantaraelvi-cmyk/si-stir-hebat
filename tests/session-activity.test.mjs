import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readLastActivity, sessionIdOf, startActivityFor } from '../src/lib/session-security.ts'

const yesterday = 1_000_000
const now = yesterday + 24 * 60 * 60 * 1000
const token = payload => `x.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.y`

beforeEach(() => {
  const items = new Map([['si-stir:last-activity', String(yesterday)], ['si-stir:activity-session', 'sesi-lama']])
  globalThis.window = { localStorage: { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) } }
})

test('sesi baru dari tautan email tidak mewarisi aktivitas sesi kemarin', () => {
  startActivityFor('sesi-baru', now)
  assert.equal(readLastActivity(), now)
})

test('sesi yang sama tetap kedaluwarsa walau halaman dibuka ulang', () => {
  startActivityFor('sesi-lama', now)
  assert.equal(readLastActivity(), yesterday)
  startActivityFor(null, now)
  assert.equal(readLastActivity(), yesterday)
})

test('session_id dibaca dari token base64url dan token rusak tidak melempar', () => {
  assert.equal(sessionIdOf(token({ session_id: 'sesi', nama: 'ÿÿ>>??' })), 'sesi')
  for (const broken of [undefined, '', 'a.b', token({ sub: 'x' }), token({ session_id: 5 })]) assert.equal(sessionIdOf(broken), null)
})
