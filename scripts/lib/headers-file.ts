// Pembaca berkas `_headers` (format Cloudflare): baris tanpa indentasi adalah pola
// path, baris berindentasi adalah `Nama: nilai`. Dipakai vite preview dan tes.
export type HeaderRule = { path: string; headers: Record<string, string> }

export function parseHeadersFile(source: string): HeaderRule[] {
  const rules: HeaderRule[] = []
  for (const raw of source.split(/\r?\n/)) {
    if (!raw.trim() || raw.trimStart().startsWith('#')) continue
    if (!/^\s/.test(raw)) { rules.push({ path: raw.trim(), headers: {} }); continue }
    const rule = rules.at(-1)
    const colon = raw.indexOf(':')
    if (!rule || colon < 0) throw new Error(`Baris _headers tidak valid: ${raw.trim()}`)
    rule.headers[raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim()
  }
  return rules
}

/** Untuk server HTTP lokal: HSTS dan upgrade-insecure-requests hanya benar di HTTPS. */
export function withoutHttpsRules(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers)
    .filter(([name]) => name !== 'Strict-Transport-Security')
    .map(([name, value]) => [name, value.replace(/;\s*upgrade-insecure-requests/, '')]))
}
