import assert from 'node:assert/strict'
import test from 'node:test'
import { APP_VERSION_META, normalizeSha, resolveBuildVersion, versionFromHtml } from '../scripts/lib/build-version.ts'

const SHA_A = 'a'.repeat(40)
const SHA_B = 'b'.repeat(40)
const SHA_C = 'c'.repeat(40)
const SHA_D = 'd'.repeat(40)

test('normalizeSha accepts only a full 40-character hex commit and lowercases it', () => {
  assert.equal(normalizeSha(` ${'AB'.repeat(20)}\n`), 'ab'.repeat(20))
  assert.equal(normalizeSha('abc1234'), null)
  assert.equal(normalizeSha(`${SHA_A}0`), null)
  assert.equal(normalizeSha(`${'g'.repeat(40)}`), null)
  assert.equal(normalizeSha('"><script>'), null)
  assert.equal(normalizeSha(undefined), null)
  assert.equal(normalizeSha(''), null)
})

test('resolveBuildVersion prefers the checked-out commit over platform variables', () => {
  const env = { WORKERS_CI_COMMIT_SHA: SHA_B, VERCEL_GIT_COMMIT_SHA: SHA_C, GITHUB_SHA: SHA_D }
  assert.equal(resolveBuildVersion({ env, gitHead: () => SHA_A }), SHA_A)
})

test('resolveBuildVersion falls back to Workers Builds, then Vercel, then GitHub Actions', () => {
  const noGit = () => null
  assert.equal(resolveBuildVersion({ env: { WORKERS_CI_COMMIT_SHA: SHA_B, VERCEL_GIT_COMMIT_SHA: SHA_C, GITHUB_SHA: SHA_D }, gitHead: noGit }), SHA_B)
  assert.equal(resolveBuildVersion({ env: { VERCEL_GIT_COMMIT_SHA: SHA_C, GITHUB_SHA: SHA_D }, gitHead: noGit }), SHA_C)
  assert.equal(resolveBuildVersion({ env: { GITHUB_SHA: SHA_D }, gitHead: noGit }), SHA_D)
  assert.equal(resolveBuildVersion({ env: {}, gitHead: noGit }), null)
})

test('resolveBuildVersion skips invalid values and a failing git lookup', () => {
  const brokenGit = () => { throw new Error('bukan repositori git') }
  assert.equal(resolveBuildVersion({ env: { WORKERS_CI_COMMIT_SHA: 'main', GITHUB_SHA: SHA_D }, gitHead: brokenGit }), SHA_D)
  assert.equal(resolveBuildVersion({ env: { GITHUB_SHA: SHA_D }, gitHead: () => 'ref: refs/heads/main' }), SHA_D)
})

test('versionFromHtml reads the app-version meta tag regardless of attribute order', () => {
  assert.equal(APP_VERSION_META, 'app-version')
  assert.equal(versionFromHtml(`<head><meta name="app-version" content="${SHA_A}"></head>`), SHA_A)
  assert.equal(versionFromHtml(`<meta content="${SHA_B}" name="app-version" />`), SHA_B)
  assert.equal(versionFromHtml('<meta name="description" content="SI STIR HEBAT">'), null)
  assert.equal(versionFromHtml('<meta name="app-version" content="bukan-sha">'), null)
  assert.equal(versionFromHtml(''), null)
})
