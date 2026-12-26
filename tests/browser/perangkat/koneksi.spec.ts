import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

const VERSI_LAMA = 'a'.repeat(40)
const VERSI_BARU = 'b'.repeat(40)

const menuCepat = (page: Page) => page.getByRole('navigation', { name: 'Navigasi cepat' })
const kabarLuring = (page: Page) => page.getByRole('alert').filter({ hasText: 'sedang offline' })
const kabarVersi = (page: Page) => page.getByRole('status').filter({ hasText: 'Versi baru' })

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

test('koneksi putus diberitahukan tanpa menghilangkan menu, lalu hilang saat tersambung', async ({ page, context }) => {
  await masukSebagai(page, 'teacher')
  await page.goto('/dashboard')
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
  await expect(kabarLuring(page)).toHaveCount(0)
  await context.setOffline(true)
  await expect(kabarLuring(page)).toBeVisible()
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
  // Tetap terlihat walau halaman sudah digulir, tanpa menutupi bilah bawah.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(kabarLuring(page)).toBeInViewport({ ratio: 1 })
  await context.setOffline(false)
  await expect(kabarLuring(page)).toHaveCount(0)
})

test('menu lengkap kembali sendiri setelah aplikasi dibuka tanpa koneksi', async ({ page, context }) => {
  let putus = true
  await masukSebagai(page, 'teacher', async (route, url) => {
    if (!putus || !url.pathname.endsWith('/profiles')) return false
    await route.abort('internetdisconnected')
    return true
  })
  await page.goto('/dashboard')
  await expect(menuCepat(page).getByRole('link', { name: 'Akun', exact: true })).toBeVisible()
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toHaveCount(0)
  await context.setOffline(true)
  await expect(kabarLuring(page)).toBeVisible()
  putus = false
  await context.setOffline(false)
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
})

test('gangguan jaringan sesaat tidak memangkas menu yang sudah tampil', async ({ page, context }) => {
  let gagal = 0
  let putus = false
  await masukSebagai(page, 'teacher', async (route, url) => {
    if (!putus || !url.pathname.endsWith('/profiles')) return false
    gagal += 1
    await route.abort('internetdisconnected')
    return true
  })
  await page.goto('/dashboard')
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
  putus = true
  await context.setOffline(true)
  await expect(kabarLuring(page)).toBeVisible()
  await context.setOffline(false)
  await expect.poll(() => gagal).toBeGreaterThan(0)
  await expect(kabarLuring(page)).toHaveCount(0)
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
})

test.describe('versi baru', () => {
  // Server dev tidak menanam penanda versi, jadi tes menyisipkannya seperti hasil build produksi.
  async function tayangkan(page: Page) {
    const rilis = { versi: VERSI_LAMA, muat: 0 }
    const html = await (await page.request.get('/index.html')).text()
    await page.route(url => url.pathname === '/dashboard' || url.pathname === '/', route => {
      if (route.request().isNavigationRequest()) rilis.muat += 1
      return route.fulfill({ contentType: 'text/html', body: html.replace('<head>', `<head><meta name="app-version" content="${rilis.versi}">`) })
    })
    return rilis
  }
  const kembaliKeTab = (page: Page) => page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })

  test('rilis baru ditawarkan, dan muat ulang memakai rilis itu', async ({ page }) => {
    await masukSebagai(page, 'teacher')
    const rilis = await tayangkan(page)
    await page.goto('/dashboard')
    await expect(menuCepat(page).getByRole('link')).toHaveCount(4)
    rilis.versi = VERSI_BARU
    await kembaliKeTab(page)
    await expect(kabarVersi(page)).toBeVisible()
    expect(rilis.muat).toBe(1)
    await kabarVersi(page).getByRole('button', { name: 'Muat ulang' }).click()
    await expect.poll(() => rilis.muat).toBe(2)
    await expect(menuCepat(page).getByRole('link')).toHaveCount(4)
    await kembaliKeTab(page)
    await expect(kabarVersi(page)).toHaveCount(0)
  })

  test('pengguna boleh menunda, dan versi yang sama tidak diberitahukan', async ({ page }) => {
    await masukSebagai(page, 'teacher')
    const rilis = await tayangkan(page)
    await page.goto('/dashboard')
    await expect(menuCepat(page).getByRole('link')).toHaveCount(4)
    const diperiksa = page.waitForResponse(response => new URL(response.url()).pathname === '/')
    await kembaliKeTab(page)
    await diperiksa
    await expect(kabarVersi(page)).toHaveCount(0)

    await page.reload()
    await expect(menuCepat(page).getByRole('link')).toHaveCount(4)
    rilis.versi = VERSI_BARU
    await kembaliKeTab(page)
    await kabarVersi(page).getByRole('button', { name: 'Nanti' }).click()
    await expect(kabarVersi(page)).toHaveCount(0)
    expect(rilis.muat).toBe(2)
  })
})

test('rilis yang belum selesai diunduh tidak memuat ulang halaman', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  const html = await (await page.request.get('/index.html')).text()
  let versi = VERSI_LAMA
  let muat = 0
  await page.route(url => url.pathname === '/dashboard' || url.pathname === '/', route => {
    if (route.request().isNavigationRequest()) muat += 1
    return route.fulfill({ contentType: 'text/html', body: html.replace('<head>', `<head><meta name="app-version" content="${versi}">`) })
  })
  // Service worker tiruan: menjawab bahwa unduhannya gagal.
  await page.addInitScript(() => {
    const controller = { postMessage: (_: string, [port]: MessagePort[]) => port.postMessage('gagal') }
    Object.defineProperty(navigator, 'serviceWorker', { value: { controller } })
  })
  await page.goto('/dashboard')
  await expect(menuCepat(page).getByRole('link')).toHaveCount(4)
  versi = VERSI_BARU
  await page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')) })
  await kabarVersi(page).getByRole('button', { name: 'Muat ulang' }).click()
  const belum = page.getByRole('status').filter({ hasText: 'Versi baru belum selesai diunduh.' })
  await expect(belum.getByRole('button', { name: 'Muat ulang' })).toBeEnabled()
  expect(muat).toBe(1)
})
