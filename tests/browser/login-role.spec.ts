import { expect, test, type Page } from '@playwright/test'

const expiredSession = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: '10000000-0000-4000-8000-000000000001', role: 'authenticated', exp: 1 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: 1,
  user: { id: '10000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'akun-uji@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
}

const roles = [
  ['Orang tua', 'parent'], ['Guru', 'teacher'], ['Kepala sekolah', 'principal'], ['Administrator', 'administrator'], ['Murid', 'student'],
] as const

// toBeVisible() tetap lolos pada opacity 0, jadi keterlihatan panel diperiksa lewat CSS.
const panel = (page: Page) => page.locator('section.login-page')
const settle = (page: Page) => page.evaluate(() => new Promise(resolve => setTimeout(resolve, 500)))

for (const path of ['/login', '/daftar']) {
  test(`switching roles keeps the page visible: ${path}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(path)
    // Bug hanya muncul bila animasi masuk sudah selesai sebelum peran diganti.
    await expect(panel(page)).toHaveCSS('opacity', '1')
    await page.getByLabel('Email', { exact: true }).fill('guru@example.test')
    for (const [label, id] of roles) {
      await page.getByRole('button', { name: label, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`${path}\\?ruang=${id}$`))
      await expect(page.getByRole('heading', { level: 2, name: `${path === '/login' ? 'Masuk' : 'Daftar'} sebagai ${label}` })).toBeVisible()
      await settle(page)
      await expect(panel(page)).toHaveCSS('opacity', '1', { timeout: 1000 })
    }
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue('guru@example.test')
    expect(errors).toEqual([])
  })

  test(`page appears after a slow session check: ${path}`, async ({ page }) => {
    await page.addInitScript(session => localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(session)), expiredSession)
    // Jawaban server ditahan sampai layar tunggu diperiksa. Jeda waktu tetap bisa habis
    // sebelum halaman selesai dimuat di mesin yang lambat.
    let answer = () => {}
    const checked = new Promise<void>(resolve => { answer = resolve })
    await page.route('https://school-abc.supabase.co/**', async route => {
      await checked
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'refresh_token_not_found', message: 'Invalid Refresh Token' }) })
    })
    await page.goto(path)
    await expect(page.locator('section.login')).toHaveText('Memuat sesi…')
    await expect(page.locator('section.login')).toHaveCSS('opacity', '1')
    answer()
    await expect(panel(page)).toBeAttached()
    await settle(page)
    await expect(panel(page)).toHaveCSS('opacity', '1', { timeout: 1000 })
  })
}

for (const width of [320, 360, 390, 561]) {
  test(`small screens fit the role picker and keep the form in place: ${width}px`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Tata letak satu kolom hanya untuk layar kecil.')
    await page.setViewportSize({ width, height: 780 })
    await page.goto('/login?ruang=student')
    await expect(panel(page)).toHaveCSS('opacity', '1')
    await page.evaluate(() => document.fonts.ready)
    // Transisi halaman menggeser <main> 8px; ukur setelah selesai.
    await settle(page)
    const formTop = () => page.locator('.login-panel').evaluate(element => Math.round(element.getBoundingClientRect().top + window.scrollY))
    const before = await formTop()
    for (const [label] of roles) {
      const option = page.getByRole('button', { name: label, exact: true })
      await option.click()
      await expect(option).toHaveAttribute('aria-pressed', 'true')
      expect(await formTop(), label).toBe(before)
      expect(await option.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(0)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
}
