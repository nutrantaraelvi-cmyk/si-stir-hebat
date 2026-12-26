import { expect, test, type Page } from '@playwright/test'
import { masukSebagai } from '../support/perangkat'

const menuCepat = (page: Page) => page.getByRole('navigation', { name: 'Navigasi cepat' })
const kartu = (page: Page) => page.getByRole('region', { name: 'Perangkat ini' })
const melebar = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

test.use({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true })

test('bilah bawah mengikuti pintasan pilihan pengguna, langsung dan setelah dibuka lagi', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  await page.goto('/dashboard')
  await expect(menuCepat(page).getByRole('link')).toHaveText([/Beranda/, /Dashboard/, /Data sekolah/, /Absensi/])

  const pintasan = page.getByRole('region', { name: 'Pintasan saya' })
  await pintasan.getByRole('button', { name: 'Atur pintasan' }).click()
  await pintasan.getByRole('checkbox', { name: 'Absensi kelas', exact: true }).uncheck()
  const pilihan = [/Dashboard/, /Jurnal/, /Materi/, /Tugas/]
  await expect(menuCepat(page).getByRole('link')).toHaveText(pilihan)
  await page.reload()
  await expect(menuCepat(page).getByRole('link')).toHaveText(pilihan)

  // Menu yang tergeser tetap ada di "Lainnya".
  await page.getByRole('button', { name: 'Lainnya', exact: true }).click()
  const laci = page.getByRole('dialog', { name: 'Menu lainnya' })
  await expect(laci.getByRole('link', { name: 'Beranda', exact: true })).toBeVisible()
  await expect(laci.getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
  await expect(laci.getByRole('link', { name: 'Jurnal', exact: true })).toHaveCount(0)
})

test('halaman masuk mengingat ruang terakhir yang dipakai di perangkat ini', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  await page.goto('/akun')
  await expect(menuCepat(page).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Selamat datang, Bapak/Ibu Guru' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Guru', exact: true })).toHaveAttribute('aria-pressed', 'true')
  // Pilihan dari beranda tetap menang.
  await page.getByRole('link', { name: 'Kembali ke beranda' }).click()
  await page.locator('.home-role-card.home-role-parent').click()
  await expect(page.getByRole('heading', { level: 1, name: 'Selamat datang, Ayah/Bunda' })).toBeVisible()
})

test('ukuran teks berlaku langsung, diingat, dan tidak membuat halaman melebar', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  await page.goto('/akun')
  const judul = kartu(page).getByRole('heading', { name: 'Perangkat ini' })
  const tinggi = async () => (await judul.boundingBox())!.height
  const semula = await tinggi()
  await kartu(page).getByRole('radio', { name: 'Sangat besar' }).check()
  await expect.poll(tinggi).toBeGreaterThan(semula * 1.2)
  for (const rute of ['/akun', '/dashboard', '/absensi', '/jurnal', '/asesmen']) {
    await page.goto(rute)
    await expect(page.getByRole('main').getByRole('heading').first()).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-teks', 'sangat-besar')
    expect(await melebar(page), rute).toBeLessThanOrEqual(1)
  }
  await page.goto('/akun')
  await expect(kartu(page).getByRole('radio', { name: 'Sangat besar' })).toBeChecked()
  await kartu(page).getByRole('radio', { name: 'Normal' }).check()
  await expect.poll(tinggi).toBeCloseTo(semula, 0)
})

test('animasi berhenti begitu dikurangi, dan pilihannya diingat', async ({ page }) => {
  await masukSebagai(page, 'teacher')
  await page.goto('/akun')
  const bergerak = () => page.getByRole('button', { name: 'Keluar', exact: true }).evaluate(tombol => getComputedStyle(tombol).transitionDuration.split(',').some(lama => parseFloat(lama) > 0))
  await expect(page.locator('html')).toHaveClass(/am-ready/)
  expect(await bergerak()).toBe(true)
  await kartu(page).getByRole('checkbox', { name: /Kurangi animasi/ }).check()
  await expect(page.locator('html')).not.toHaveClass(/am-ready/)
  expect(await bergerak()).toBe(false)
  await page.reload()
  await expect(kartu(page).getByRole('checkbox', { name: /Kurangi animasi/ })).toBeChecked()
  await expect(page.locator('html')).not.toHaveClass(/am-ready/)
})
