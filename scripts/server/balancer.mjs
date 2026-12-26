import { Agent, request } from 'node:http'

// Header sambungan antar-dua titik; tidak boleh diteruskan ke pengguna.
const HOP_HEADERS = new Set(['connection', 'keep-alive', 'transfer-encoding'])
const MAX_REST_MS = 60_000

/**
 * Penyeimbang beban untuk berkas statis. Permintaan diberikan ke replika yang paling longgar,
 * bergiliran bila sama. Semua permintaan hanya membaca, jadi replika yang putus, menggantung,
 * atau menjawab 5xx aman digantikan replika lain. Jawaban ditahan sampai utuh, sehingga
 * replika yang mati di tengah pengiriman pun tidak terlihat pengguna.
 */
export function createBalancer({ timeoutMs = 5000, restMs = 2000 } = {}) {
  const agent = new Agent({ keepAlive: true })
  const targets = new Map()
  let turn = 0

  function next(tried) {
    const open = [...targets.values()].filter(target => !tried.has(target))
    const rested = open.filter(target => target.restUntil <= Date.now())
    // Lebih baik mencoba replika yang sedang diistirahatkan daripada langsung menolak.
    return (rested.length ? rested : open).sort((a, b) => a.active - b.active || a.lastTurn - b.lastTurn)[0]
  }

  function ask(target, { method, url, headers }) {
    return new Promise((resolve, reject) => {
      const match = headers['if-none-match']
      const upstream = request({
        host: '127.0.0.1', port: target.port, method, path: url, agent,
        headers: match ? { 'if-none-match': match } : {}, signal: AbortSignal.timeout(timeoutMs),
      }, response => {
        const parts = []
        response.on('data', part => parts.push(part))
        response.on('error', reject)
        response.on('end', () => {
          if (response.statusCode >= 500) return reject(new Error(`Replika menjawab ${response.statusCode}.`))
          resolve({
            status: response.statusCode, body: Buffer.concat(parts),
            headers: Object.fromEntries(Object.entries(response.headers).filter(([name]) => !HOP_HEADERS.has(name))),
          })
        })
      })
      upstream.on('error', reject)
      upstream.end()
    })
  }

  /** Tiap gagal berturut-turut menggandakan istirahatnya, agar replika yang menggantung jarang menahan pengguna. */
  function rest(target) {
    const now = Date.now()
    if (target.restUntil > now) return // Permintaan serentak yang gagal bersama dihitung sekali.
    target.restUntil = now + Math.min(restMs * 2 ** target.failures, Math.max(restMs, MAX_REST_MS))
    target.failures += 1
  }

  async function forward(req) {
    const tried = new Set()
    for (let target = next(tried); target; target = next(tried)) {
      tried.add(target)
      target.active += 1
      target.lastTurn = ++turn
      try {
        const answer = await ask(target, req)
        target.restUntil = 0
        target.failures = 0
        return answer
      } catch {
        rest(target)
      } finally { target.active -= 1 }
    }
    return {
      status: 503, body: 'Server sedang disiapkan. Coba lagi sebentar lagi.',
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '2' },
    }
  }

  return {
    add(port) { targets.set(port, { port, active: 0, lastTurn: 0, restUntil: 0, failures: 0 }) },
    remove(port) { targets.delete(port) },
    async handle(req, res) {
      const { status, headers, body } = await forward(req)
      res.writeHead(status, headers).end(body)
    },
    close() { agent.destroy() },
  }
}
