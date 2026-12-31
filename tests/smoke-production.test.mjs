import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const smoke = fileURLToPath(new URL('../scripts/smoke-production.mjs', import.meta.url))
const html = '<title>SI STIR HEBAT</title><div id="root"></div><script type="module" src="/assets/main.js"></script>'

test('smoke requires a JavaScript bundle and a database-level denial for a row-free anonymous probe', async t => {
  let apiStatus = 403
  let apiBody = { code: '42501' }
  let assetIsHtml = false
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/rest/v1/profiles') {
      assert.equal(url.searchParams.get('limit'), '0')
      assert.equal(request.headers.authorization, undefined)
      assert.ok(request.headers.apikey?.startsWith('sb_publishable_'))
      response.writeHead(apiStatus, { 'content-type': 'application/json' }).end(JSON.stringify(apiBody))
    } else if (url.pathname === '/assets/main.js' && !assetIsHtml) {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end('export {}')
    } else {
      response.writeHead(200, { 'content-type': 'text/html' }).end(html)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = `http://127.0.0.1:${server.address().port}`
  const env = { ...process.env, VITE_SUPABASE_URL: origin, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuv_12345678' }
  const check = () => run(process.execPath, [smoke, origin], { env })

  assert.match((await check()).stdout, /Smoke 5\/5 lulus/)
  apiBody = { message: 'Invalid API key' }
  apiStatus = 401
  await assert.rejects(check(), { code: 1, stderr: /REST menolak akses anonim/ })
  apiStatus = 200
  apiBody = []
  await assert.rejects(check(), { code: 1, stderr: /REST menolak akses anonim/ })
  apiStatus = 403
  apiBody = { code: '42501' }
  assetIsHtml = true
  await assert.rejects(check(), { code: 1, stderr: /bundel produksi/ })
})

test('smoke compares the deployed app-version with SMOKE_EXPECTED_SHA only when it is set', async t => {
  const deployed = 'a'.repeat(40)
  let page = html.replace('<title>', `<meta name="app-version" content="${deployed}"><title>`)
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/assets/main.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end('export {}')
    } else {
      response.writeHead(200, { 'content-type': 'text/html' }).end(page)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = `http://127.0.0.1:${server.address().port}`
  const env = { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '', SMOKE_EXPECTED_SHA: '' }
  const check = expected => run(process.execPath, [smoke, origin], { env: { ...env, SMOKE_EXPECTED_SHA: expected } })

  const unchecked = await check('')
  assert.match(unchecked.stdout, /Smoke 4\/4 lulus/)
  assert.match(unchecked.stdout, new RegExp(`Versi tayang: ${deployed}`))

  assert.match((await check(deployed.toUpperCase())).stdout, /LULUS Versi tayang sesuai SHA rilis[\s\S]*Smoke 5\/5 lulus/)
  await assert.rejects(check('b'.repeat(40)), { code: 1, stderr: /Versi tayang sesuai SHA rilis/ })
  await assert.rejects(check('main'), { code: 2, stderr: /SMOKE_EXPECTED_SHA/ })

  page = html
  await assert.rejects(check(deployed), { code: 1, stderr: /Versi tayang sesuai SHA rilis/ })
})

test('smoke sends the Vercel automation bypass header only to the app, never to Supabase', async t => {
  const seen = { app: [], api: [] }
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/rest/v1/profiles') {
      seen.api.push(request.headers['x-vercel-protection-bypass'])
      response.writeHead(403, { 'content-type': 'application/json' }).end(JSON.stringify({ code: '42501' }))
      return
    }
    seen.app.push(request.headers['x-vercel-protection-bypass'])
    if (request.headers['x-vercel-protection-bypass'] !== 'bypass-secret-123') {
      response.writeHead(401, { 'content-type': 'text/html' }).end('Authentication Required')
    } else if (url.pathname === '/assets/main.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end('export {}')
    } else {
      response.writeHead(200, { 'content-type': 'text/html' }).end(html)
    }
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))
  const origin = `http://127.0.0.1:${server.address().port}`
  const env = { ...process.env, VITE_SUPABASE_URL: origin, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefghijklmnopqrstuv_12345678' }

  await assert.rejects(run(process.execPath, [smoke, origin], { env: { ...env, VERCEL_AUTOMATION_BYPASS_SECRET: '' } }), { code: 1, stderr: /Beranda dapat dibuka/ })
  seen.app.length = 0
  assert.match((await run(process.execPath, [smoke, origin], { env: { ...env, VERCEL_AUTOMATION_BYPASS_SECRET: 'bypass-secret-123' } })).stdout, /Smoke 5\/5 lulus/)
  assert.ok(seen.app.length >= 3 && seen.app.every(value => value === 'bypass-secret-123'))
  assert.ok(seen.api.length > 0 && seen.api.every(value => value === undefined))
})
