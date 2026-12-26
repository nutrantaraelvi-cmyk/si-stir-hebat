import type { Locator, Page, Route } from '@playwright/test'

/** Ukuran layar yang harus bisa mengoperasikan aplikasi. Satu daftar untuk semua tes perangkat. */
export const DAFTAR_PERANGKAT = [
  { nama: 'Android kecil 360x800', viewport: { width: 360, height: 800 }, sentuh: true },
  { nama: 'iPhone 390x844', viewport: { width: 390, height: 844 }, sentuh: true },
  { nama: 'ponsel lanskap 844x390', viewport: { width: 844, height: 390 }, sentuh: true },
  { nama: 'tablet Android 800x1280', viewport: { width: 800, height: 1280 }, sentuh: true },
  { nama: 'iPad 820x1180', viewport: { width: 820, height: 1180 }, sentuh: true },
  { nama: 'iPad lanskap 1180x820', viewport: { width: 1180, height: 820 }, sentuh: true },
  { nama: 'laptop 1366x768', viewport: { width: 1366, height: 768 }, sentuh: false },
  { nama: 'PC 1920x1080', viewport: { width: 1920, height: 1080 }, sentuh: false },
] as const

export type Peran = 'administrator' | 'principal' | 'teacher' | 'student' | 'parent' | 'pending'

export const ID_PENGGUNA = '10000000-0000-4000-8000-000000000001'
const KUNCI_SESI = 'sb-school-abc-auth-token'
const pengguna = { id: ID_PENGGUNA, aud: 'authenticated', role: 'authenticated', email: 'akun-uji@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }

function sesiUji() {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const isi = Buffer.from(JSON.stringify({ sub: ID_PENGGUNA, role: 'authenticated', exp })).toString('base64url')
  return { access_token: `eyJhbGciOiJIUzI1NiJ9.${isi}.test-signature`, refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: pengguna }
}

const json = (route: Route, data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })

/** Masuk sebagai peran tertentu dengan API tiruan. `tangani` boleh menjawab permintaan lebih dulu (kembalikan true). */
export async function masukSebagai(page: Page, peran: Peran, tangani?: (route: Route, url: URL) => Promise<boolean> | boolean) {
  const sesi = sesiUji()
  await page.addInitScript(([kunci, nilai]) => { localStorage.setItem(kunci, nilai) }, [KUNCI_SESI, JSON.stringify(sesi)])
  await page.route('https://school-abc.supabase.co/**', async route => {
    const url = new URL(route.request().url())
    if (tangani && await tangani(route, url)) return
    if (url.pathname.endsWith('/token')) return json(route, sesi)
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/user')) return json(route, { user: pengguna })
    if (url.pathname.endsWith('/profiles')) return json(route, [{ id: ID_PENGGUNA, full_name: 'Pengguna Uji', role: peran }])
    if (url.pathname.endsWith('/rpc/dashboard_overview')) return json(route, {
      profile: { full_name: 'Pengguna Uji', role: peran },
      active: { students: 12, teachers: 3, classes: 2 },
      supervision_stages: { 1: 0, 2: 0, 3: 0, 4: 0 },
      teaching_modules: { submitted: 0, returned: 0 },
      announcements: { published_count: 0, draft_count: 0, recent: [] },
    })
    if (route.request().method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' } })
    return json(route, [])
  })
}

/** Rasio kontras WCAG antara teks dan latar solid terdekat di belakangnya. */
export function rasioKontras(elemen: Locator): Promise<number> {
  return elemen.evaluate(node => {
    const warna = (nilai: string) => {
      const [r, g, b, a = 1] = (nilai.match(/[\d.]+/g) ?? []).map(Number)
      return { r, g, b, a }
    }
    const terang = ({ r, g, b }: { r: number; g: number; b: number }) => {
      const [x, y, z] = [r, g, b].map(kanal => { const v = kanal / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 })
      return .2126 * x + .7152 * y + .0722 * z
    }
    let latar = { r: 255, g: 255, b: 255, a: 1 }
    for (let induk: Element | null = node; induk; induk = induk.parentElement) {
      const kandidat = warna(getComputedStyle(induk).backgroundColor)
      if (kandidat.a > .95) { latar = kandidat; break }
    }
    const [teks, dasar] = [terang(warna(getComputedStyle(node).color)), terang(latar)]
    return (Math.max(teks, dasar) + .05) / (Math.min(teks, dasar) + .05)
  })
}
