import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

const AKTIVITAS = 'si-stir:last-activity'
const judul = (page: Page) => page.getByRole('heading', { level: 1, name: 'Absensi' })
const menutup = (page: Page) => page.getByRole('status').filter({ hasText: 'Menutup akun' })

/** Perangkat ditinggal lebih dari 30 menit, lalu dibuka lagi. */
const tinggalkan = (page: Page) => page.evaluate(kunci => {
  localStorage.setItem(kunci, String(Date.now() - 31 * 60_000))
  document.dispatchEvent(new Event('visibilitychange'))
}, AKTIVITAS)

test('isi halaman langsung hilang saat sesi berakhir, walau server belum terjangkau', async ({ page }) => {
  const server = { mati: false }
  await masukSebagai(page, 'teacher', async route => {
    if (server.mati) await route.abort('internetdisconnected')
    return server.mati
  })
  await page.clock.install()
  await page.goto('/absensi')
  await expect(judul(page)).toBeVisible()

  // Token ikut kedaluwarsa, sehingga pustaka login mencoba memperbaruinya sampai sekitar 25 detik.
  server.mati = true
  await page.evaluate(() => {
    const kunci = 'sb-school-abc-auth-token'
    localStorage.setItem(kunci, JSON.stringify({ ...JSON.parse(localStorage.getItem(kunci)!), expires_at: Math.floor(Date.now() / 1000) - 60 }))
  })
  await tinggalkan(page)
  await expect(menutup(page)).toBeVisible()
  await expect(judul(page)).toHaveCount(0)

  // Sentuhan pemakai berikutnya tidak menghidupkan sesi itu lagi.
  await menutup(page).click()
  await page.clock.runFor(3_000)
  await expect(menutup(page)).toBeVisible()
  await expect(page.getByText('akun-uji@example.test')).toHaveCount(0)

  await expect.poll(async () => { await page.clock.runFor(1_000); return page.getByLabel('Email').count() }, { intervals: [50] }).toBe(1)
  await expect(page.getByText('Sesi berakhir karena tidak ada aktivitas selama 30 menit.')).toBeVisible()
  // Sisa penghitung tidak boleh langsung mengakhiri sesi berikutnya, misalnya dari tautan lupa kata sandi.
  expect(await page.evaluate(kunci => localStorage.getItem(kunci), AKTIVITAS)).toBeNull()
})

test('sesi yang sudah berakhir tidak sempat memuat data saat aplikasi dibuka lagi', async ({ page }) => {
  const dibaca: string[] = []
  await masukSebagai(page, 'teacher', (_, url) => { dibaca.push(url.pathname); return false })
  await page.addInitScript(kunci => localStorage.setItem(kunci, String(Date.now() - 31 * 60_000)), AKTIVITAS)
  await page.goto('/absensi')
  await expect(page).toHaveURL(/\/login/)
  expect(dibaca.filter(jalur => /attendance|students|school_classes/.test(jalur))).toEqual([])
})

test('keluar otomatis yang gagal dicoba lagi, tidak macet di layar menutup akun', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  await page.clock.install()
  await page.goto('/absensi')
  await expect(judul(page)).toBeVisible()
  await page.evaluate(() => {
    const asli = Storage.prototype.removeItem
    let gagal = 0
    Storage.prototype.removeItem = function (kunci: string) {
      if (kunci === 'sb-school-abc-auth-token' && ++gagal <= 3) throw new DOMException('Terkunci', 'InvalidStateError')
      return asli.call(this, kunci)
    }
  })
  await tinggalkan(page)
  await expect(menutup(page)).toBeVisible()
  await expect.poll(async () => { await page.clock.runFor(1_000); return page.getByLabel('Email').count() }, { intervals: [50] }).toBe(1)
})
