// Server untuk hasil build: satu penyeimbang beban di depan beberapa proses replika.
// Pemakaian: npm run build, lalu npm run server
//   npm run server -- --port 4180 --replicas 3
//   npm run server -- --host 0.0.0.0 --cert sekolah.pem --key sekolah-key.pem
// Produksi tidak memakai ini: Cloudflare sudah membagi beban di jaringannya sendiri.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createSecureServer } from 'node:https'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { createBalancer } from './balancer.mjs'
import { loadSite } from './site.mjs'

const REPLICA = fileURLToPath(new URL('./replica.mjs', import.meta.url))
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1'])
const DEFAULT_REPLICAS = Math.min(3, Math.max(2, availableParallelism() - 1))

export async function startServer({ folder = 'dist', host = '127.0.0.1', port = 4180, replicas = DEFAULT_REPLICAS, tls } = {}) {
  if (!Number.isInteger(replicas) || replicas < 1 || replicas > 16) throw new RangeError('Jumlah replika harus 1 sampai 16.')
  if (!tls && !LOOPBACK.has(host)) {
    throw new Error('Perangkat lain hanya dilayani lewat HTTPS. Tanpa HTTPS browser mematikan mode offline dan pengaman aplikasi. Isi --cert dan --key.')
  }
  await loadSite(folder) // Gagal di sini dengan pesan jelas, bukan di setiap replika.

  const balancer = createBalancer()
  const server = tls ? createSecureServer(tls, balancer.handle) : createServer(balancer.handle)
  server.listen(port, host)
  await once(server, 'listening')

  const children = new Map()
  let stopped
  const spawn = () => new Promise(settled => {
    if (stopped) return settled()
    const child = fork(REPLICA, [folder, tls ? 'https' : 'http'], { execArgv: [] })
    children.set(child, null)
    child.once('message', message => { children.set(child, message.port); balancer.add(message.port); settled() })
    child.once('exit', () => {
      const served = children.get(child)
      children.delete(child)
      balancer.remove(served)
      // Yang sempat melayani langsung diganti; yang gagal sejak awal dicoba lagi pelan-pelan.
      if (!stopped) setTimeout(spawn, served ? 100 : 5000)
      settled()
    })
  })
  await Promise.all(Array.from({ length: replicas }, spawn))

  async function stop() {
    const closed = [once(server, 'close'), ...[...children.keys()].map(child => once(child, 'exit'))]
    server.close()
    server.closeAllConnections()
    for (const child of children.keys()) child.kill()
    balancer.close()
    await Promise.all(closed)
  }

  const running = () => [...children].filter(([, served]) => served).map(([child, served]) => ({ pid: child.pid, port: served }))
  if (!running().length) {
    await (stopped = stop())
    throw new Error('Tidak ada replika yang berhasil berjalan. Pesan galatnya ada di atas.')
  }

  return {
    url: `${tls ? 'https' : 'http'}://${LOOPBACK.has(host) ? host : 'localhost'}:${server.address().port}`,
    replicas: running,
    stop: () => (stopped ??= stop()),
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    folder: { type: 'string', default: 'dist' }, host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'string', default: '4180' }, replicas: { type: 'string', default: String(DEFAULT_REPLICAS) },
    cert: { type: 'string' }, key: { type: 'string' },
  } })
  try {
    if (!values.cert !== !values.key) throw new Error('HTTPS membutuhkan --cert dan --key sekaligus.')
    const tls = values.cert && values.key ? { cert: readFileSync(values.cert), key: readFileSync(values.key) } : undefined
    const server = await startServer({ folder: values.folder, host: values.host, port: Number(values.port), replicas: Number(values.replicas), tls })
    console.log(`Aplikasi siap di ${server.url} dengan ${server.replicas().length} replika. Tekan Ctrl+C untuk berhenti.`)
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void server.stop().then(() => process.exit(0)))
  } catch (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${values.port} sedang dipakai program lain. Pilih port lain dengan --port.` : error.message)
    process.exitCode = 1
  }
}
