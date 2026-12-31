import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000041'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const expiresAt = Math.floor(Date.now() / 1000) + 3600
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: expiresAt })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: expiresAt,
  user,
}

async function setup(page: Page) {
  await page.addInitScript(stored => localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(stored)), session)
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort())
  await page.route('https://school-abc.supabase.co/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/user')) return route.fulfill({ json: { user } })
    if (path.endsWith('/profiles')) return route.fulfill({ json: [{ id: userId, role: 'administrator', full_name: 'Data Contoh Admin' }] })
    if (path.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ json: 0 })
    if (path.includes('/rpc/')) return route.fulfill({ status: 503, json: { message: 'Unavailable' } })
    return route.fulfill({ json: [], headers: { 'content-range': '*/0' } })
  })
}

// Pindah halaman di dalam SPA, sama seperti menekan tautan menu, tanpa memuat ulang dokumen.
async function navigateInApp(page: Page, path: string) {
  await page.evaluate(target => {
    window.history.pushState({}, '', target)
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  }, path)
}

test('halaman yang gagal tidak menjatuhkan navigasi dan pulih saat pindah halaman', async ({ page }) => {
  await setup(page)
  await page.route('**/src/features/audit/AuditLog.tsx*', route => route.abort())
  await page.goto('/audit')

  const failure = page.getByRole('heading', { name: 'Halaman ini belum dapat ditampilkan' })
  await expect(failure).toBeVisible()
  await expect(page.locator('header').first()).toBeVisible()
  await expect(page.locator('main')).toHaveCount(1)

  await page.evaluate(() => { (window as Window & { tandaDokumen?: boolean }).tandaDokumen = true })
  await navigateInApp(page, '/pengumuman')
  await expect(page.getByRole('heading', { name: 'Pengumuman', exact: true }).first()).toBeVisible()
  await expect(failure).toHaveCount(0)
  expect(await page.evaluate(() => (window as Window & { tandaDokumen?: boolean }).tandaDokumen)).toBe(true)
})

test('tombol muat ulang memulihkan halaman yang gagal diunduh', async ({ page }) => {
  await setup(page)
  let blocked = true
  await page.route('**/src/features/audit/AuditLog.tsx*', route => blocked ? route.abort() : route.continue())
  await page.goto('/audit')
  await expect(page.getByRole('heading', { name: 'Halaman ini belum dapat ditampilkan' })).toBeVisible()

  blocked = false
  await page.getByRole('button', { name: 'Muat ulang halaman' }).click()
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible()
  await expect(page).toHaveURL(/\/audit$/)
})
