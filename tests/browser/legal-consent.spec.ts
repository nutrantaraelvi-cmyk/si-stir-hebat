import { expect, test, type Page } from '@playwright/test'

type SignupBody = { email: string; data: Record<string, unknown> }

async function openAsGuest(page: Page, path: string) {
  const signups: SignupBody[] = []
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.method() !== 'POST' || !pathname.endsWith('/signup')) throw new Error(`Permintaan Supabase tidak dikenal: ${request.method()} ${pathname}`)
    const body = request.postDataJSON() as SignupBody
    signups.push(body)
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: '10000000-0000-4000-8000-000000000041', aud: 'authenticated', role: 'authenticated', email: body.email, app_metadata: {}, user_metadata: body.data, identities: [], created_at: '2026-01-01T00:00:00Z' }),
    })
  })
  await page.goto(path)
  return signups
}

for (const { path, title, other } of [
  { path: '/privasi', title: 'Kebijakan Privasi', other: 'Syarat Penggunaan' },
  { path: '/syarat', title: 'Syarat Penggunaan', other: 'Kebijakan Privasi' },
]) {
  test(`${path} terbuka tanpa akun, muat di layar, dan bertaut ke ${other}`, async ({ page }) => {
    await openAsGuest(page, path)
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { level: 1, name: title })).toBeVisible()
    await expect(main.getByText(/^Versi \d{1,2} \S+ \d{4}$/)).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

    await main.getByRole('navigation', { name: 'Halaman terkait' }).getByRole('link', { name: other }).click()
    await expect(main.getByRole('heading', { level: 1, name: other })).toBeInViewport()
  })
}

test('footer menautkan halaman hukum dengan target sentuh 44px dan membukanya dari atas', async ({ page }) => {
  await openAsGuest(page, '/')
  const legal = page.getByRole('navigation', { name: 'Informasi hukum' })
  for (const name of ['Kebijakan Privasi', 'Syarat Penggunaan']) {
    const box = await legal.getByRole('link', { name }).boundingBox()
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
  }
  // Kunjungan kedua: halaman sudah termuat, jadi tinggi layar tidak menyusut dulu.
  await legal.getByRole('link', { name: 'Syarat Penggunaan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Syarat Penggunaan' })).toBeInViewport()
  await legal.getByRole('link', { name: 'Kebijakan Privasi' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Kebijakan Privasi' })).toBeInViewport()
  await legal.getByRole('link', { name: 'Syarat Penggunaan' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Syarat Penggunaan' })).toBeInViewport()
})

test('pendaftaran ditahan sampai persetujuan dicentang, lalu mengirim versi kebijakan', async ({ page }) => {
  const signups = await openAsGuest(page, '/daftar?ruang=parent')
  await page.getByLabel('Nama lengkap').fill('Data Contoh Wali')
  await page.getByLabel('Email').fill('wali@example.test')
  await page.getByLabel('Kata sandi').fill('kata-sandi-contoh')
  const consent = page.getByRole('checkbox', { name: /Saya sudah membaca dan menyetujui.*pemrosesan data anak saya/ })
  await expect(consent).not.toBeChecked()

  await page.getByRole('button', { name: 'Buat akun' }).click()
  expect(await consent.evaluate((box: HTMLInputElement) => box.validity.valueMissing)).toBe(true)
  expect(signups).toHaveLength(0)

  await consent.check()
  await page.getByRole('button', { name: 'Buat akun' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Pendaftaran diterima' })).toBeVisible()
  expect(signups).toHaveLength(1)
  expect(signups[0].data).toEqual({
    full_name: 'Data Contoh Wali',
    requested_role: 'parent',
    privacy_consent_version: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
  })
})

test('ganti peran mengosongkan centang karena isi persetujuannya berbeda', async ({ page }) => {
  await openAsGuest(page, '/daftar?ruang=teacher')
  const consent = page.locator('#register-consent')
  await consent.check()
  await page.getByRole('group', { name: 'Pilih peran pendaftaran' }).getByRole('button', { name: /Orang tua/ }).click()
  await expect(page.getByRole('checkbox', { name: /pemrosesan data anak saya/ })).not.toBeChecked()
})

test('pendaftaran murid meminta izin orang tua atau wali', async ({ page }) => {
  await openAsGuest(page, '/daftar?ruang=student')
  await expect(page.getByRole('checkbox', { name: /Orang tua\/wali mengizinkan pendaftaran ini/ })).toBeVisible()
  await expect(page.locator('.register-consent').getByRole('link', { name: 'Kebijakan Privasi' })).toHaveAttribute('href', '/privasi')
})
