import test from 'node:test'
import assert from 'node:assert/strict'
import { recordAuthEvent } from '../src/lib/session-security.ts'

test('catatan audit tidak menahan logout walau pustaka login masih menunggu token', async () => {
  // supabase-js menunggu token sebelum fetch, jadi sinyal batalnya belum berpengaruh.
  const client = { rpc: () => ({ abortSignal: () => new Promise(() => {}) }) }
  const mulai = performance.now()
  await recordAuthEvent(client, 'logout', 50)
  assert.ok(performance.now() - mulai < 1_000)
})

test('catatan audit yang gagal tidak menggagalkan logout', async () => {
  await recordAuthEvent({ rpc: () => ({ abortSignal: () => Promise.reject(new Error('putus')) }) }, 'logout', 50)
})
