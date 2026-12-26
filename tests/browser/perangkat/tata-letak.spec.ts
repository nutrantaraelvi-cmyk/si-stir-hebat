import { expect, test } from '@playwright/test'
import { DAFTAR_PERANGKAT, masukSebagai, rasioKontras } from '../support/perangkat'

const [ponsel, laptop] = [DAFTAR_PERANGKAT[1], DAFTAR_PERANGKAT[6]]

for (const { nama, viewport, sentuh } of [ponsel, laptop]) test.describe(`tombol utama, ${nama}`, () => {
  test.use({ viewport, isMobile: sentuh, hasTouch: sentuh })
  for (const [peran, tombol] of [['student', 'Buka materi'], ['teacher', 'Buka absensi kelas'], ['parent', 'Kehadiran anak'], ['principal', 'Buka supervisi']] as const) {
    test(`terbaca di ruang ${peran}`, async ({ page }) => {
      await masukSebagai(page, peran)
      await page.goto('/dashboard')
      const aksi = page.getByRole('link', { name: tombol, exact: true }).first()
      await expect(aksi).toBeVisible()
      // Regresi: teks ungu di atas latar ungu (rasio 1) pada ruang murid dan guru.
      expect(await rasioKontras(aksi)).toBeGreaterThanOrEqual(4.5)
    })
  }
})

for (const { nama, viewport, sentuh } of DAFTAR_PERANGKAT) test.describe(nama, () => {
  test.use({ viewport, isMobile: sentuh, hasTouch: sentuh })

  for (const [peran, rute] of [['administrator', '/dashboard'], ['teacher', '/absensi'], ['parent', '/ruang-orang-tua']] as const) {
    test(`halaman tidak melebar dan bagian akhirnya terjangkau: ${peran} ${rute}`, async ({ page }) => {
      await masukSebagai(page, peran)
      await page.goto(rute)
      await expect(page.locator('main h1').first()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
      if (rute === '/dashboard') {
        // Regresi: kartu dasbor tanpa jarak dalam, sehingga baris tanggal menempel ke garis tepi.
        expect(await page.locator('.board.dashboard').evaluate(kartu => parseFloat(getComputedStyle(kartu).paddingTop))).toBeGreaterThanOrEqual(16)
      }
      const bilah = page.getByRole('navigation', { name: 'Navigasi cepat' })
      if (!await bilah.isVisible()) return
      // Isi terakhir halaman tidak boleh tertutup bilah bawah sesudah digulir sampai habis.
      await expect.poll(() => page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        const kaki = document.querySelector('footer')!.getBoundingClientRect().bottom
        return Math.round(kaki - document.querySelector('.bottom-nav')!.getBoundingClientRect().top)
      })).toBeLessThanOrEqual(0)
    })
  }

  if (sentuh && viewport.width > 360) for (const [peran, rute] of [['administrator', '/dashboard'], ['teacher', '/jadwal']] as const) {
    test(`kolom isian ramah sentuh: ${peran} ${rute}`, async ({ page }) => {
      await masukSebagai(page, peran)
      await page.goto(rute)
      const kolom = page.locator('main').locator('input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), select, textarea').filter({ visible: true })
      await expect(kolom.first()).toBeVisible()
      for (const satu of await kolom.all()) {
        const { huruf, tinggi } = await satu.evaluate(node => ({ huruf: parseFloat(getComputedStyle(node).fontSize), tinggi: node.getBoundingClientRect().height }))
        // Di bawah 16px, Safari iOS memperbesar halaman sendiri saat kolom diketuk.
        expect(huruf).toBeGreaterThanOrEqual(16)
        expect(tinggi).toBeGreaterThanOrEqual(44)
      }
    })
  }
})

test.describe('ponsel lanskap sempit', () => {
  test.use({ viewport: { width: 740, height: 360 }, isMobile: true, hasTouch: true })
  test('bilah bawah ringkas agar isi halaman tetap terlihat', async ({ page }) => {
    await masukSebagai(page, 'teacher')
    await page.goto('/dashboard')
    const bilah = page.getByRole('navigation', { name: 'Navigasi cepat' })
    await expect(bilah.getByRole('link')).toHaveCount(4)
    expect((await bilah.boundingBox())!.height).toBeLessThanOrEqual(60)
    for (const tautan of await bilah.getByRole('link').all()) {
      const kotak = (await tautan.boundingBox())!
      expect(kotak.height).toBeGreaterThanOrEqual(44)
      expect(kotak.width).toBeGreaterThanOrEqual(44)
    }
  })
})
