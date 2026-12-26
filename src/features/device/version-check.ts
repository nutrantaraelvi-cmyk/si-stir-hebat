// Membandingkan versi aplikasi yang sedang berjalan dengan yang tayang di hosting.
// Tidak memakai `updatefound`: isi sw.js sama di setiap rilis, jadi peristiwa itu tidak muncul.

/** Sama dengan APP_VERSION_META di scripts/lib/build-version.ts (dijaga tests/version-check.test.mjs). */
export const VERSION_META = 'app-version'

const PATTERN = new RegExp(`<meta name="${VERSION_META}" content="([0-9a-f]{40})"`)

export function readVersion(html: string): string | null {
  return PATTERN.exec(html)?.[1] ?? null
}

async function fetchLivePage(): Promise<string> {
  const response = await fetch('/', { cache: 'no-store', credentials: 'omit' })
  return response.ok ? response.text() : ''
}

/** Versi baru yang sudah tayang, atau null bila sama, tidak diketahui, atau jaringan gagal. */
export async function findNewVersion(current: string | null, loadPage: () => Promise<string> = fetchLivePage): Promise<string | null> {
  if (!current) return null
  try {
    const live = readVersion(await loadPage())
    return live && live !== current ? live : null
  } catch {
    return null
  }
}
