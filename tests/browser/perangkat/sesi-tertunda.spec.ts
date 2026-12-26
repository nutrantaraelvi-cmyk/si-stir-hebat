import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

const kabarTertunda = (page: Page) => page.getByRole('alert').filter({ hasText: 'sesi Anda belum bisa diperiksa' })

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

/** Token akses hanya berlaku satu jam, jadi aplikasi yang dibuka lagi sesudahnya harus memperbaruinya ke server dulu. */
async function masukLaluTokenKedaluwarsa(page: Page) {
  const server = { mati: true, dihubungi: 0 }
  await masukSebagai(page, 'teacher', async (route, url) => {
    if (!server.mati) return false
    if (url.pathname.endsWith('/token')) server.dihubungi += 1
    await route.abort('internetdisconnected')
    return true
  })
  await page.addInitScript(() => {
    const kunci = 'sb-school-abc-auth-token'
    localStorage.setItem(kunci, JSON.stringify({ ...JSON.parse(localStorage.getItem(kunci)!), expires_at: Math.floor(Date.now() / 1000) - 60 }))
  })
  await page.clock.install()
  return server
}

test('sesi yang belum bisa diperiksa tidak dianggap keluar, dan bisa dicoba lagi', async ({ page }) => {
  const server = await masukLaluTokenKedaluwarsa(page)
  await page.goto('/absensi')
  await expect(page.getByText('Memuat sesi…')).toBeVisible()
  await page.clock.runFor(8_500)
  await expect(kabarTertunda(page)).toBeVisible()
  // Pustaka login berhenti mencoba setelah delapan kali, sekitar 25 detik.
  await expect.poll(async () => { await page.clock.runFor(1_000); return server.dihubungi }, { intervals: [50] }).toBeGreaterThanOrEqual(8)
  await page.clock.runFor(1_000)
  await expect(kabarTertunda(page)).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/absensi')

  server.mati = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
})

test('halaman yang tertunda terbuka sendiri begitu perangkat tersambung', async ({ page, context }) => {
  const server = await masukLaluTokenKedaluwarsa(page)
  await page.goto('/absensi')
  await context.setOffline(true)
  await page.clock.runFor(8_500)
  await expect(kabarTertunda(page)).toBeVisible()
  server.mati = false
  await context.setOffline(false)
  await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()
})

test('gagal masuk karena server tidak terjangkau tidak dihitung sebagai salah kata sandi', async ({ page }) => {
  await page.route('https://school-abc.supabase.co/**', route => route.abort('internetdisconnected'))
  await page.goto('/login')
  await page.getByLabel('Email').fill('akun-uji@example.test')
  await page.getByLabel('Kata sandi', { exact: true }).fill('sandi-uji-benar')
  const masuk = page.getByRole('button', { name: 'Masuk', exact: true })
  for (let percobaan = 0; percobaan < 6; percobaan += 1) {
    await masuk.click()
    await expect(page.getByRole('alert')).toHaveText('Server belum bisa dihubungi. Periksa internet, lalu coba lagi.')
  }
  await expect(masuk).toBeEnabled()
})

test('akun bisa dikeluarkan dari perangkat walau sesinya belum bisa diperiksa', async ({ page }) => {
  await masukLaluTokenKedaluwarsa(page)
  await page.goto('/absensi')
  await page.clock.runFor(8_500)
  await page.getByRole('button', { name: 'Keluar' }).click()
  await expect.poll(async () => { await page.clock.runFor(1_000); return new URL(page.url()).pathname }, { intervals: [50] }).toBe('/login')
  await expect(page.getByLabel('Email')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('sb-school-abc-auth-token'))).toBeNull()
})

test('masuk saat sesi lama masih diperiksa langsung membuka dashboard', async ({ page }) => {
  let lepaskan = () => {}
  const lama = new Promise<void>(selesai => { lepaskan = selesai })
  await masukSebagai(page, 'teacher', async (_, url) => {
    if (url.searchParams.get('grant_type') === 'refresh_token') await lama
    return false
  })
  await page.addInitScript(() => {
    const kunci = 'sb-school-abc-auth-token'
    const sesi = JSON.parse(localStorage.getItem(kunci)!)
    localStorage.setItem(kunci, JSON.stringify({ ...sesi, expires_at: Math.floor(Date.now() / 1000) - 60 }))
  })
  await page.clock.install()
  await page.goto('/login')
  await page.clock.runFor(8_500)
  await page.getByLabel('Email').fill('akun-uji@example.test')
  await page.getByLabel('Kata sandi', { exact: true }).fill('sandi-uji-benar')
  const jawaban = page.waitForResponse(respons => respons.url().includes('grant_type=password'))
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await jawaban
  await page.waitForTimeout(500)
  expect(new URL(page.url()).pathname).toBe('/login')
  await expect(page.getByRole('button', { name: 'Coba lagi' })).toHaveCount(0)
  lepaskan()
  await expect(page).toHaveURL(/\/dashboard/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
