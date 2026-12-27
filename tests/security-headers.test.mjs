import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { parseHeadersFile } from '../scripts/lib/headers-file.ts'

const rules = parseHeadersFile(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'))
const rule = path => rules.find(item => item.path === path)?.headers
const global = rule('/*')
const header = key => global?.[key]

test('_headers memasang header keamanan pada semua rute', () => {
  assert.ok(global, 'aturan header untuk /* wajib ada')
  assert.equal(header('X-Content-Type-Options'), 'nosniff')
  assert.equal(header('X-Frame-Options'), 'DENY')
  assert.equal(header('Referrer-Policy'), 'strict-origin-when-cross-origin')
  assert.match(header('Permissions-Policy') ?? '', /camera=\(\)/)
  assert.match(header('Strict-Transport-Security') ?? '', /max-age=\d{8,}/)
})

test('CSP mengizinkan Supabase dan huruf sendiri, tetapi tidak inline script atau eval', () => {
  const csp = header('Content-Security-Policy') ?? ''
  const directive = name => csp.split(';').map(part => part.trim()).find(part => part.startsWith(`${name} `)) ?? ''
  // Satu-satunya skrip luar: Cloudflare Turnstile (CAPTCHA login/daftar/lupa kata sandi).
  assert.equal(directive('script-src'), "script-src 'self' https://challenges.cloudflare.com")
  assert.equal(directive('frame-src'), "frame-src 'self' blob: https://challenges.cloudflare.com")
  assert.doesNotMatch(directive('script-src'), /unsafe-inline/)
  assert.doesNotMatch(csp, /unsafe-eval/)
  assert.match(directive('connect-src'), /https:\/\/\*\.supabase\.co/)
  assert.match(directive('connect-src'), /wss:\/\/\*\.supabase\.co/)
  assert.equal(directive('font-src'), "font-src 'self' data:")
  assert.equal(directive('style-src'), "style-src 'self' 'unsafe-inline'")
  assert.match(directive('worker-src'), /'self'/)
  assert.equal(directive('frame-ancestors'), "frame-ancestors 'none'")
  assert.equal(directive('object-src'), "object-src 'none'")
})

test('aset ber-hash tetap di-cache lama dan service worker tidak di-cache', () => {
  assert.equal(rule('/assets/*')?.['Cache-Control'], 'public, max-age=31536000, immutable')
  assert.equal(rule('/sw.js')?.['Cache-Control'], 'no-cache')
})

test('wrangler.jsonc melayani dist/ sebagai SPA dan aset hilang dibalas 404', async () => {
  const source = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
  const config = JSON.parse(source)
  assert.equal(config.assets.directory, './dist')
  assert.equal(config.assets.not_found_handling, 'single-page-application')
  assert.equal(config.main, 'worker/index.js')
  assert.equal(config.assets.binding, 'ASSETS')
  const worker = (await import('../worker/index.js')).default
  const served = []
  const env = { ASSETS: { fetch: async request => { served.push(new URL(request.url).pathname); return new Response('<!doctype html>') } } }
  const missing = await worker.fetch(new Request('https://contoh.test/assets/lama.js'), env)
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('Cache-Control'), 'no-store')
  const route = await worker.fetch(new Request('https://contoh.test/dashboard/murid?x=1'), env)
  assert.equal(route.status, 200)
  assert.deepEqual(served, ['/'])
  assert.equal(existsSync(new URL('../public/_redirects', import.meta.url)), false)
})

// Masa transisi Vercel → Cloudflare: hapus tes ini bersama vercel.json.
test('vercel.json memakai header yang sama persis dengan _headers', { skip: !existsSync(new URL('../vercel.json', import.meta.url)) }, () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  const toPath = source => source.replace('/(.*)', '/*')
  const fromVercel = vercel.headers.map(item => ({ path: toPath(item.source), headers: Object.fromEntries(item.headers.map(h => [h.key, h.value])) }))
  assert.deepEqual(fromVercel, rules)
})
