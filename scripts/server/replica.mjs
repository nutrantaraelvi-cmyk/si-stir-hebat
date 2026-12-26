// Satu proses pelayan. Dijalankan oleh start.mjs, bukan langsung.
import { createServer } from 'node:http'
import { loadSite } from './site.mjs'

const [folder, scheme] = process.argv.slice(2)
const serve = await loadSite(folder, { https: scheme === 'https' })
const server = createServer({ keepAliveTimeout: 65_000 }, (req, res) => {
  serve({ method: req.method, url: req.url, headers: req.headers }).then(
    ({ status, headers, body }) => res.writeHead(status, headers).end(body),
    () => res.writeHead(500).end(),
  )
})
server.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }))
// Induk berhenti, normal atau paksa: jangan tinggalkan proses yatim.
process.on('disconnect', () => process.exit(0))
