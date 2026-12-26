import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'

const kartu = (page: Page) => page.getByRole('region', { name: 'Perangkat ini' })
const bukaMenu = async (page: Page) => {
  await page.getByRole('button', { name: 'Lainnya', exact: true }).click()
  return page.getByRole('dialog', { name: 'Menu lainnya' })
}

test.describe('iPhone', () => {
  test.use({ userAgent: UA_IPHONE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('panduan pasang tampil di halaman Akun dan langsung terlihat saat dibuka dari menu', async ({ page }) => {
    await masukSebagai(page, 'parent')
    await page.goto('/akun')
    await expect(kartu(page).getByText('Tambah ke Layar Utama')).toBeVisible()
    // Safari tidak punya dialog pasang, jadi tidak boleh ada tombol yang tidak melakukan apa-apa.
    await expect(kartu(page).getByRole('button')).toHaveCount(0)

    const menu = await bukaMenu(page)
    await menu.getByText('Pasang aplikasi', { exact: true }).click()
    await expect(menu.getByText('Tambah ke Layar Utama')).toBeInViewport()
  })

  test('aplikasi yang dibuka dari ikonnya tidak menawarkan pemasangan lagi', async ({ page }) => {
    await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { value: true }) })
    await masukSebagai(page, 'parent')
    await page.goto('/akun')
    await expect(kartu(page).getByText('sudah terpasang')).toBeVisible()
    const menu = await bukaMenu(page)
    await expect(menu.getByRole('link').first()).toBeVisible()
    await expect(menu.getByText('Pasang aplikasi', { exact: true })).toHaveCount(0)
  })
})

test.describe('Android', () => {
  test.use({ userAgent: UA_ANDROID, viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

  // Browser asli mengirim peristiwa ini sendiri; di tes dikirim manual agar bisa diperiksa di dua mesin browser.
  const tawarkanPasang = (page: Page, gagal = false) => page.evaluate(rusak => {
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => {
        document.documentElement.dataset.dialogPasang = 'terbuka'
        if (rusak) throw new Error('ditolak browser')
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    }))
  }, gagal)

  test('satu ketukan membuka dialog pasang milik browser', async ({ page }) => {
    await masukSebagai(page, 'teacher')
    await page.goto('/akun')
    await expect(kartu(page).getByText('Instal dan buat pintasan')).toBeVisible()
    await tawarkanPasang(page)
    await kartu(page).getByRole('button', { name: 'Pasang aplikasi' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-dialog-pasang', 'terbuka')
    await page.evaluate(() => { window.dispatchEvent(new Event('appinstalled')) })
    await expect(kartu(page).getByText('sudah terpasang')).toBeVisible()
  })

  test('menu menyediakan tombol pasang yang sama', async ({ page }) => {
    await masukSebagai(page, 'teacher')
    await page.goto('/dashboard')
    await tawarkanPasang(page)
    await (await bukaMenu(page)).getByRole('button', { name: 'Pasang aplikasi' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-dialog-pasang', 'terbuka')
  })

  test('langkah manual muncul lagi bila dialog browser gagal dibuka', async ({ page }) => {
    const galat: string[] = []
    page.on('pageerror', error => galat.push(error.message))
    await masukSebagai(page, 'teacher')
    await page.goto('/akun')
    await expect(kartu(page)).toBeVisible()
    await tawarkanPasang(page, true)
    await kartu(page).getByRole('button', { name: 'Pasang aplikasi' }).click()
    await expect(kartu(page).getByText('Instal dan buat pintasan')).toBeVisible()
    expect(galat).toEqual([])
  })
})
