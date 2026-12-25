import { expect, test } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000041'
const factor = { id: 'factor-1', factor_type: 'totp', status: 'verified', friendly_name: 'Uji', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'guru@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z', factors: [factor] }
const tokenFor = (aal: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({
  sub: userId, role: 'authenticated', aal, amr: [{ method: 'recovery', timestamp: 1 }], exp: Math.floor(Date.now() / 1000) + 3600,
})).toString('base64url')}.sig-${aal}`

// Supabase Auth menolak PUT /user berisi kata sandi dari akun ber-2FA selama
// sesinya aal1, tanpa pengecualian untuk sesi dari tautan pemulihan.
test('akun ber-2FA memasukkan kode dulu, lalu mengganti kata sandi dari tautan pemulihan', async ({ page }) => {
  const passwordUpdates: string[] = []
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', async route => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    const elevated = (request.headers().authorization ?? '').includes('sig-aal2')
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (pathname.endsWith('/auth/v1/user') && request.method() === 'PUT') {
      if (!elevated) return json({ code: 401, error_code: 'insufficient_aal', msg: 'AAL2 session is required to update email or password when MFA is enabled.' }, 401)
      passwordUpdates.push(String(request.postDataJSON().password))
      return json(user)
    }
    if (pathname.endsWith('/auth/v1/user')) return json(user)
    if (pathname.endsWith('/factors/factor-1/challenge')) return json({ id: 'challenge-1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 })
    if (pathname.endsWith('/factors/factor-1/verify')) return json({ access_token: tokenFor('aal2'), refresh_token: 'browser-test-refresh-2', token_type: 'bearer', expires_in: 3600, user })
    if (!elevated) return json({ code: '42501', message: 'mfa_required' }, 403)
    if (pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })
    if (pathname.endsWith('/profiles')) return json([{ role: 'teacher', full_name: 'Data Contoh Guru' }])
    return json([])
  })

  const link = new URLSearchParams({ access_token: tokenFor('aal1'), refresh_token: 'browser-test-refresh', token_type: 'bearer', expires_in: '3600', type: 'recovery' })
  await page.goto(`/kata-sandi#${link}`)
  await expect(page.getByRole('heading', { name: 'Verifikasi dua langkah' })).toBeVisible()
  await expect(page.getByLabel('Kata sandi baru', { exact: true })).toHaveCount(0)

  await page.getByLabel('Kode 6 angka').fill('123456')
  await page.getByRole('button', { name: 'Verifikasi' }).click()
  await expect(page.getByRole('heading', { name: 'Ubah kata sandi' })).toBeVisible()
  await page.getByLabel('Kata sandi baru', { exact: true }).fill('data contoh baru 1')
  await page.getByLabel('Konfirmasi kata sandi baru').fill('data contoh baru 1')
  await page.getByRole('button', { name: 'Simpan kata sandi' }).click()
  await expect(page.getByText('Kata sandi berhasil diubah.')).toBeVisible()
  expect(passwordUpdates).toEqual(['data contoh baru 1'])
})
