import test from 'node:test'
import assert from 'node:assert/strict'
import { BASE_LOCK_MS, FREE_ATTEMPTS, MAX_LOCK_MS, SERVER_LOCK_MS, formatWait, isRateLimitError, isWrongPassword, loginProblemMessage, registerFailure, registerServerLimit, remainingLockMs } from '../src/lib/login-throttle.ts'

const fresh = { failures: 0, lockedUntil: 0 }

function failTimes(count, now = 1000) {
  let state = fresh
  for (let i = 0; i < count; i++) state = registerFailure(state, now)
  return state
}

test('first failures stay unlocked, the fifth locks for the base period', () => {
  assert.equal(remainingLockMs(failTimes(FREE_ATTEMPTS - 1), 1000), 0)
  assert.equal(remainingLockMs(failTimes(FREE_ATTEMPTS), 1000), BASE_LOCK_MS)
})

test('each further failure doubles the lock up to the maximum', () => {
  assert.equal(remainingLockMs(failTimes(FREE_ATTEMPTS + 1), 1000), BASE_LOCK_MS * 2)
  assert.equal(remainingLockMs(failTimes(FREE_ATTEMPTS + 20), 1000), MAX_LOCK_MS)
})

test('lock expires with time', () => {
  const state = failTimes(FREE_ATTEMPTS, 1000)
  assert.equal(remainingLockMs(state, 1000 + BASE_LOCK_MS), 0)
})

test('server rate limit locks without counting a failure and never shortens a longer lock', () => {
  const limited = registerServerLimit(fresh, 1000)
  assert.deepEqual(limited, { failures: 0, lockedUntil: 1000 + SERVER_LOCK_MS })
  const long = { failures: 9, lockedUntil: 1000 + MAX_LOCK_MS }
  assert.equal(registerServerLimit(long, 1000).lockedUntil, long.lockedUntil)
})

test('recognises Supabase rate limit errors only', () => {
  assert.ok(isRateLimitError({ status: 429 }))
  assert.ok(isRateLimitError({ code: 'over_request_rate_limit' }))
  assert.ok(isRateLimitError({ message: 'Request rate limit reached' }))
  assert.ok(!isRateLimitError({ status: 400, message: 'Invalid login credentials' }))
})

test('formats waits in Indonesian', () => {
  assert.equal(formatWait(29_100), '30 detik')
  assert.equal(formatWait(60_000), '1 menit')
  assert.equal(formatWait(90_000), '1 menit 30 detik')
})

test('hanya email atau kata sandi salah yang dihitung menuju kunci', () => {
  assert.equal(isWrongPassword({ status: 400, code: 'invalid_credentials' }), true)
  assert.equal(isWrongPassword({ status: 400, message: 'Invalid login credentials' }), true)
  const network = { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' }
  const others = [
    [network, /Koneksi/], [{ status: 503, message: 'unavailable' }, /Koneksi/],
    [{ status: 400, code: 'email_not_confirmed' }, /belum dikonfirmasi/],
    [{ status: 400, code: 'captcha_failed' }, /Pemeriksaan keamanan/],
    [{ status: 400, code: 'user_banned' }, /dinonaktifkan/],
    [{ status: 422, code: 'kode_baru' }, /gangguan pada layanan/],
  ]
  for (const [error, message] of others) {
    assert.equal(isWrongPassword(error), false, JSON.stringify(error))
    assert.match(loginProblemMessage(error), message)
  }
})
