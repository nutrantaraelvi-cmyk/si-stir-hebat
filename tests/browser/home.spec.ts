import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
})

// StrictMode memasang lapisan gerak dua kali di dev; kartu yang sudah ditandai
// harus tetap diamati ulang agar tidak terjebak transparan.
test('home role and vision cards become visible when scrolled into view', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Mulai dari ruangmu' })).toBeAttached()

  const roleCard = page.locator('.home-role-card').first()
  await roleCard.scrollIntoViewIfNeeded()
  await expect(roleCard).toHaveCSS('opacity', '1')

  const visionCard = page.locator('.home-service-card').first()
  await visionCard.scrollIntoViewIfNeeded()
  await expect(visionCard).toHaveCSS('opacity', '1')

  const closing = page.locator('.home-closing')
  await closing.scrollIntoViewIfNeeded()
  await expect(closing).toHaveCSS('opacity', '1')
})
