import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const agents = ['aplikasi', 'data', 'absensi']
const statuses = ['working', 'checking', 'done', 'blocked']
const runtime = fileURLToPath(new URL('./runtime.local/', import.meta.url))
const port = 4768
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/office.css', ['office.css', 'text/css; charset=utf-8']],
  ['/office.js', ['office.js', 'text/javascript; charset=utf-8']],
])

function eventFile(agent) {
  return join(runtime, `${agent}.ndjson`)
}

function snapshot() {
  return Object.fromEntries(agents.map(agent => {
    let source
    try {
      source = readFileSync(eventFile(agent), 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      source = ''
    }
    // A reader may sample a write before its newline reaches disk.
    const entries = source.split('\n').slice(0, -1).slice(-20).map(line => JSON.parse(line))
    return [agent, entries]
  }))
}

function report([agent, status, task, detail = '']) {
  if (!agents.includes(agent) || !statuses.includes(status) || !task?.trim() || task.length > 130 || detail.length > 350) {
    console.error('Pemakaian: node tools/agent-office/office.mjs report <aplikasi|data|absensi> <working|checking|done|blocked> "Tugas" "Rincian singkat"')
    process.exitCode = 1
    return
  }
  mkdirSync(runtime, { recursive: true })
  appendFileSync(eventFile(agent), `${JSON.stringify({ status, task, detail, at: new Date().toISOString() })}\n`)
  console.log(`Aktivitas ${agent} tercatat.`)
}

function serve() {
  const clients = new Set()
  let previous
  const server = createServer((request, response) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    const validHosts = [`127.0.0.1:${port}`, `localhost:${port}`]
    if (request.method !== 'GET' || !validHosts.includes(request.headers.host)) {
      response.writeHead(403).end()
      return
    }
    if (request.url === '/events') {
      response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
      response.write(`data: ${JSON.stringify(snapshot())}\n\n`)
      clients.add(response)
      response.on('close', () => clients.delete(response))
      return
    }
    const asset = assets.get(request.url)
    if (!asset) {
      response.writeHead(404).end()
      return
    }
    const [file, type] = asset
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
    response.writeHead(200, { 'Content-Type': type })
    response.end(readFileSync(new URL(`./${file}`, import.meta.url)))
  })
  const refresh = setInterval(() => {
    if (clients.size === 0) return
    const current = JSON.stringify(snapshot())
    if (current === previous) return
    previous = current
    for (const client of clients) client.write(`data: ${current}\n\n`)
  }, 750)
  refresh.unref()
  server.listen(port, '127.0.0.1', () => console.log(`Kantor Agen SI STIR HEBAT tersedia di http://127.0.0.1:${port}`))
}

const [action, ...args] = process.argv.slice(2)
if (action === 'report') report(args)
else if (action === 'serve') serve()
else {
  console.error('Pemakaian: node tools/agent-office/office.mjs <serve|report>')
  process.exitCode = 1
}
