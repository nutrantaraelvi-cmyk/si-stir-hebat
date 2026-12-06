import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Workflow utama yang menjadi status wajib `verify` di branch protection.
export const MAIN_WORKFLOW = 'ci.yml'

// Validasi statis untuk semua workflow. Mengembalikan daftar pesan galat.
export function checkWorkflows(workflowsDir, packageJson) {
  const scripts = packageJson.scripts ?? {}
  const files = readdirSync(workflowsDir).filter(name => name.endsWith('.yml') || name.endsWith('.yaml'))
  const errors = []

  if (!files.length) errors.push('Tidak ada workflow pada .github/workflows.')
  if (!files.includes(MAIN_WORKFLOW)) errors.push(`Workflow utama ${MAIN_WORKFLOW} tidak ada.`)

  for (const file of files) {
    const source = readFileSync(resolve(workflowsDir, file), 'utf8')

    // Aturan umum untuk setiap workflow.
    if (source.includes('\t')) errors.push(`${file}: gunakan spasi, bukan tab.`)
    if (!/^permissions:/m.test(source)) errors.push(`${file}: permissions tingkat atas belum disetel.`)
    if (/^permissions:\s*write-all/m.test(source)) errors.push(`${file}: permissions write-all tidak diizinkan.`)
    if (source.includes('setup-node') && !source.includes("node-version: '24'")) errors.push(`${file}: node-version 24 belum disetel.`)
    if (source.includes('pull_request_target')) errors.push(`${file}: pull_request_target tidak diizinkan (kode PR bisa membaca secret).`)

    for (const [, action] of source.matchAll(/uses:\s*([^\s#]+)/g)) {
      if (action.startsWith('./')) continue
      if (!/@[0-9a-f]{40}$/.test(action)) errors.push(`${file}: action ${action} harus dipin ke SHA commit 40 karakter.`)
    }

    // Secret hosted hanya boleh dipakai oleh job yang berada di balik GitHub Environment.
    if (/secrets\.(SUPABASE_[A-Z_]+|VERCEL_TOKEN)/.test(source)) {
      if (!/^\s+environment:/m.test(source)) errors.push(`${file}: memakai secret hosted tanpa environment.`)
      if (/^\s*pull_request:/m.test(source)) errors.push(`${file}: memakai secret hosted dan dipicu pull_request.`)
    }

    for (const [, name] of source.matchAll(/npm run ([a-z0-9:_-]+)/g)) {
      if (!scripts[name]) errors.push(`${file}: skrip "npm run ${name}" tidak ada di package.json.`)
    }
  }

  // Aturan khusus workflow utama: harus mencakup setiap langkah `npm run check`.
  if (files.includes(MAIN_WORKFLOW)) {
    const source = readFileSync(resolve(workflowsDir, MAIN_WORKFLOW), 'utf8')
    const required = [
      'npm ci',
      'playwright install',
      'npm run test:browser',
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_PUBLISHABLE_KEY',
      'supabase start',
      'supabase/tests',
    ]
    for (const command of (scripts.check ?? '').split('&&').map(part => part.trim()).filter(Boolean)) {
      required.push(command)
    }
    for (const needle of required) {
      if (!source.includes(needle)) errors.push(`${MAIN_WORKFLOW}: langkah "${needle}" tidak ada.`)
    }
    if (!/^permissions:\s*\n\s*contents:\s*read/m.test(source)) errors.push(`${MAIN_WORKFLOW}: permission contents: read belum disetel.`)
    if (!/^ {2}verify:\s*$/m.test(source)) errors.push(`${MAIN_WORKFLOW}: job gerbang "verify" tidak ada.`)
  }

  return { files, errors }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const { files, errors } = checkWorkflows(fileURLToPath(new URL('../.github/workflows/', import.meta.url)), packageJson)
  if (errors.length) {
    console.error('Pemeriksaan workflow CI gagal:')
    for (const message of errors) console.error(`- ${message}`)
    process.exit(1)
  }
  console.log(`Workflow CI OK: ${files.length} berkas valid, action dipin SHA, dan memakai skrip yang tersedia.`)
}
