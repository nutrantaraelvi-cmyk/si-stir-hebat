// Penanda versi build: SHA commit yang dibakar ke index.html sebagai
// <meta name="app-version">. Dipakai smoke untuk membuktikan bahwa yang tayang
// adalah commit yang baru dirilis, dan membantu mencocokkan laporan galat dengan rilis.
// Hanya sintaks yang bisa dihapus tipe-nya, agar Node bisa mengimpor berkas ini langsung.
import { execFileSync } from 'node:child_process'

export const APP_VERSION_META = 'app-version'

const SHA_PATTERN = /^[0-9a-f]{40}$/

// Urutan sumber saat commit yang di-checkout tidak bisa dibaca dari git.
// GITHUB_SHA paling akhir: di release.yml commit trigger bisa berbeda dari SHA
// yang di-checkout, jadi git HEAD selalu didahulukan.
const PLATFORM_SHA_VARIABLES = ['WORKERS_CI_COMMIT_SHA', 'VERCEL_GIT_COMMIT_SHA', 'GITHUB_SHA'] as const

export function normalizeSha(value: string | null | undefined): string | null {
  const sha = (value ?? '').trim().toLowerCase()
  return SHA_PATTERN.test(sha) ? sha : null
}

export function readGitHead(cwd: string = process.cwd()): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
  } catch {
    return null
  }
}

type ResolveOptions = {
  env: Record<string, string | undefined>
  gitHead?: () => string | null
}

export function resolveBuildVersion({ env, gitHead = readGitHead }: ResolveOptions): string | null {
  let fromGit: string | null
  try {
    fromGit = normalizeSha(gitHead())
  } catch {
    fromGit = null
  }
  if (fromGit) return fromGit
  for (const name of PLATFORM_SHA_VARIABLES) {
    const sha = normalizeSha(env[name])
    if (sha) return sha
  }
  return null
}

export function versionFromHtml(html: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!new RegExp(`\\bname=["']${APP_VERSION_META}["']`, 'i').test(tag)) continue
    const content = /\bcontent=["']([^"']*)["']/i.exec(tag)
    return normalizeSha(content?.[1])
  }
  return null
}
