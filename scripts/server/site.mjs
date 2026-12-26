import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'
import worker from '../../worker/index.js'
import { parseHeadersFile, withoutHttpsRules } from '../lib/headers-file.ts'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8',
}
const EMPTY = Buffer.alloc(0)

async function readFolder(folder) {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true }).catch(() => [])
  const files = entries.filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name))
    // Berkas titik seperti .env.local tidak pernah bagian dari hasil build.
    .filter(file => !relative(folder, file).split(/[\\/]/).some(part => part.startsWith('.')))
  return new Map(await Promise.all(files.map(async file => [`/${relative(folder, file).replaceAll('\\', '/')}`, await readFile(file)])))
}

const matches = (pattern, path) => pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path

function plain(status, text, headers = {}) {
  return { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...headers }, body: Buffer.from(text) }
}

function isCached(ifNoneMatch, etag) {
  return (ifNoneMatch ?? '').split(',').some(item => item.trim().replace(/^W\//, '') === etag)
}

/**
 * Melayani folder build seperti Cloudflare: berkas yang cocok dikirim dengan aturan `_headers`,
 * sisanya ditangani kode worker/index.js yang sama dengan produksi. Semua berkas dibaca ke
 * memori saat mulai, jadi alamat dari luar hanya menjadi kunci pencarian, tidak pernah jalur disk.
 */
export async function loadSite(folder, { https = false } = {}) {
  const files = await readFolder(folder)
  // index.html saja belum cukup: akar proyek juga punya, dan isinya bukan untuk dilayani.
  if (!files.has('/index.html') || ![...files.keys()].some(path => path.startsWith('/assets/'))) throw new Error(`Folder "${folder}" belum berisi hasil build. Jalankan npm run build lebih dulu.`)
  const rules = parseHeadersFile(String(files.get('/_headers') ?? ''))
    .map(rule => ({ path: rule.path, headers: https ? rule.headers : withoutHttpsRules(rule.headers) }))

  const assets = new Map([...files].filter(([path]) => path !== '/_headers').map(([path, body]) => {
    const extra = rules.filter(rule => matches(rule.path, path)).flatMap(rule => Object.entries(rule.headers))
    return [path, { status: 200, body, headers: {
      'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
      'cache-control': 'public, max-age=0, must-revalidate',
      etag: `"${createHash('sha256').update(body).digest('base64url').slice(0, 27)}"`,
      'content-length': body.length,
      ...Object.fromEntries(extra.map(([name, value]) => [name.toLowerCase(), value])),
    } }]
  }))
  const page = assets.get('/index.html')

  /** Lewat Worker produksi: aset yang hilang 404, rute lain mendapat index.html. */
  async function route(url) {
    let served = false
    const response = await worker.fetch(new Request(url), { ASSETS: { fetch: async () => { served = true; return new Response() } } })
    return served ? page : { status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) }
  }

  async function answer(address) {
    let path, url
    try {
      path = decodeURIComponent(address.split('?')[0])
      url = new URL(address, 'http://situs.lokal')
    } catch { return plain(400, 'Alamat tidak valid.') }
    // Cloudflare mengalihkan /index.html ke alamat kanonisnya.
    if (path === '/index.html') return { status: 307, headers: { location: '/' }, body: EMPTY }
    return (path === '/' ? page : assets.get(path)) ?? route(url)
  }

  return async function serve({ method, url, headers }) {
    if (method !== 'GET' && method !== 'HEAD') return plain(405, 'Metode tidak didukung.', { allow: 'GET, HEAD' })
    const result = await answer(url)
    if (result.headers.etag && isCached(headers['if-none-match'], result.headers.etag)) {
      return { status: 304, headers: Object.fromEntries(Object.entries(result.headers).filter(([name]) => name !== 'content-length')), body: EMPTY }
    }
    return method === 'HEAD' ? { ...result, body: EMPTY } : result
  }
}
