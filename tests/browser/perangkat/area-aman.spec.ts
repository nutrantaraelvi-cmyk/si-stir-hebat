import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

type Sisi = { top: number; right: number; bottom: number; left: number }

// Simulasi poni dan bilah beranda. Hanya Chromium yang bisa menirukannya, dan nilainya muncul
// walau viewport-fit tidak dipasang; tag itu diperiksa di tests/pwa-manifest.test.mjs.
async function pasangPoni(page: Page, sisi: Sisi) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { ...sisi, topMax: sisi.top, rightMax: sisi.right, bottomMax: sisi.bottom, leftMax: sisi.left } })
}

test.skip(({ browserName }) => browserName !== 'chromium', 'Area aman hanya bisa disimulasikan di Chromium.')

test.describe('iPhone tegak', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  test('kepala halaman dan bilah bawah berada di dalam area aman', async ({ page }) => {
    await pasangPoni(page, { top: 47, right: 0, bottom: 34, left: 0 })
    await masukSebagai(page, 'teacher')
    await page.goto('/dashboard')
    const bilah = page.getByRole('navigation', { name: 'Navigasi cepat' })
    await expect(bilah.getByRole('link')).toHaveCount(4)
    const kotak = (await bilah.boundingBox())!
    expect(844 - (kotak.y + kotak.height)).toBeGreaterThanOrEqual(34)
    // Regresi: jarak aman dihitung dua kali sehingga bilah setinggi 108px.
    expect(kotak.height).toBeLessThanOrEqual(80)
    expect((await page.locator('header.header').boundingBox())!.y).toBeGreaterThanOrEqual(47)
    // Isi terakhir tetap terjangkau di atas bilah.
    await expect.poll(() => page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight)
      return Math.round(document.querySelector('footer')!.getBoundingClientRect().bottom - document.querySelector('.bottom-nav')!.getBoundingClientRect().top)
    })).toBeLessThanOrEqual(0)
  })
})

test.describe('iPhone lanskap', () => {
  test.use({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })
  test('isi, bilah bawah, dan menu tidak tertutup poni di kiri dan kanan', async ({ page }) => {
    await pasangPoni(page, { top: 0, right: 47, bottom: 21, left: 47 })
    await masukSebagai(page, 'teacher')
    await page.goto('/dashboard')
    const diDalam = async (nama: string, kotak: { x: number; width: number } | null) => {
      expect(kotak, nama).not.toBeNull()
      expect(kotak!.x, `${nama} kiri`).toBeGreaterThanOrEqual(47)
      expect(kotak!.x + kotak!.width, `${nama} kanan`).toBeLessThanOrEqual(844 - 47)
    }
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await diDalam('kepala halaman', await page.locator('header.header').boundingBox())
    await diDalam('kartu isi', await page.locator('.board').first().boundingBox())
    await diDalam('bilah bawah', await page.getByRole('navigation', { name: 'Navigasi cepat' }).boundingBox())
    await page.getByRole('button', { name: 'Lainnya', exact: true }).click()
    const menu = page.getByRole('dialog', { name: 'Menu lainnya' })
    await expect(menu.getByRole('link').first()).toBeVisible()
    for (const tautan of await menu.getByRole('link').all()) await diDalam('tautan menu', await tautan.boundingBox())
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
  })
})

test.describe('iPad lanskap', () => {
  test.use({ viewport: { width: 1180, height: 820 }, isMobile: true, hasTouch: true })
  test('bilah samping tidak tertutup bilah beranda', async ({ page }) => {
    await pasangPoni(page, { top: 24, right: 0, bottom: 20, left: 0 })
    await masukSebagai(page, 'administrator')
    await page.goto('/dashboard')
    await expect(page.getByRole('navigation', { name: 'Navigasi utama' })).toBeVisible()
    const kotak = (await page.locator('header.header').boundingBox())!
    expect(kotak.y).toBeGreaterThanOrEqual(24)
    expect(820 - (kotak.y + kotak.height)).toBeGreaterThanOrEqual(20)
  })
})
