import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000031'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user,
}
const applicantId = '20000000-0000-4000-8000-0000000000a1'

type Account = { profile_id: string; full_name: string; email: string; created_at: string; requested_role: string | null; verified_role: string | null; verified_at: string | null }

const fillerAccount = (index: number): Account => ({ profile_id: `30000000-0000-4000-8000-${String(index).padStart(12, '0')}`, full_name: `Data Contoh Pendaftar ${index}`, email: `pendaftar-${index}@example.test`, created_at: '2026-11-25T01:00:00Z', requested_role: 'parent', verified_role: null, verified_at: null })

async function setup(page: Page, role = 'administrator', extraAccounts = 0) {
  const accounts: Account[] = [{ profile_id: applicantId, full_name: 'Data Contoh Wali', email: 'wali-baru@example.test', created_at: '2026-11-26T01:00:00Z', requested_role: 'parent', verified_role: null, verified_at: null }, ...Array.from({ length: extraAccounts }, (_, index) => fillerAccount(index + 1))]
  const calls: { path: string; body: unknown }[] = []
  await page.addInitScript(({ storedSession }) => {
    localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(storedSession))
  }, { storedSession: session })
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', route => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = request.method() === 'POST' ? request.postDataJSON() : undefined
    if (url.pathname.includes('/rpc/')) calls.push({ path: url.pathname.split('/').at(-1) ?? '', body })
    if (url.pathname.endsWith('/user')) return json({ user })
    if (url.pathname.endsWith('/profiles')) return json([{ id: userId, full_name: 'Data Contoh Admin', role }])
    if (url.pathname.endsWith('/rpc/list_pending_school_accounts')) return json(accounts)
    if (url.pathname.endsWith('/rpc/verify_school_account_identity')) {
      Object.assign(accounts[0], { verified_role: body.verified_role, verified_at: '2026-11-26T02:00:00Z' })
      return route.fulfill({ status: 204 })
    }
    if (url.pathname.endsWith('/rpc/assign_school_role')) {
      if (body.next_role !== accounts[0].verified_role) return json({ code: '55000', message: 'Identity must be verified for this role first' }, 400)
      accounts.splice(0, 1)
      return route.fulfill({ status: 204 })
    }
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if (request.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' } })
    return json([])
  })
  return calls
}

test('administrator bell lists a new registrant and opens the two-step verification', async ({ page }) => {
  const calls = await setup(page)
  await page.goto('/dashboard')
  const bell = page.getByRole('button', { name: 'Notifikasi pendaftar: 1 akun menunggu verifikasi' })
  await expect(bell).toBeVisible()
  await bell.click()
  const panel = page.getByRole('region', { name: 'Pendaftar menunggu verifikasi' })
  await expect(panel.getByText('Mendaftar sebagai Orang Tua/Wali · Menunggu langkah 1')).toBeVisible()
  await panel.getByRole('link', { name: /Data Contoh Wali/ }).click()

  await expect(page).toHaveURL(new RegExp(`/akun-sekolah\\?akun=${applicantId}`))
  const review = page.getByRole('region', { name: 'Verifikasi Data Contoh Wali' })
  await expect(review.getByLabel('Peran yang dicocokkan')).toHaveValue('parent')
  const next = review.getByRole('button', { name: 'Identitas cocok, lanjut ke langkah 2' })
  await expect(next).toBeDisabled()
  for (const box of await review.getByRole('checkbox').all()) await box.check()
  await next.click()
  await expect(page.getByText(/Langkah 1 selesai/)).toBeVisible()
  expect(calls.some(call => call.path === 'assign_school_role')).toBe(false)

  const activate = review.getByRole('button', { name: 'Aktifkan akun' })
  await expect(activate).toBeDisabled()
  await review.getByRole('checkbox', { name: /Saya yakin mengaktifkan akun ini sebagai Orang Tua\/Wali/ }).check()
  await activate.click()
  await expect(page.getByText('Akun wali-baru@example.test aktif sebagai Orang Tua/Wali. Pemilik akun mendapat notifikasi.')).toBeVisible()
  await expect(page.getByRole('region', { name: /^Verifikasi / })).toHaveCount(0)
  expect(calls.filter(call => ['verify_school_account_identity', 'assign_school_role'].includes(call.path))).toEqual([
    { path: 'verify_school_account_identity', body: { target_profile_id: applicantId, verified_role: 'parent' } },
    { path: 'assign_school_role', body: { target_profile_id: applicantId, next_role: 'parent' } },
  ])
  await expect(page.getByRole('button', { name: 'Notifikasi pendaftar: tidak ada akun menunggu' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  // Serah terima ke penautan: jenis dan email terisi, tanpa UUID di URL.
  await page.getByRole('link', { name: 'Tautkan ke data anak' }).click()
  await expect(page).toHaveURL(/\/tautan-akun$/)
  await expect(page.getByLabel('Jenis tautan')).toHaveValue('parent')
  await expect(page.getByLabel('Email akun')).toHaveValue('wali-baru@example.test')
})

test('activating a principal offers no registry link', async ({ page }) => {
  await setup(page)
  await page.goto(`/akun-sekolah?akun=${applicantId}`)
  const review = page.getByRole('region', { name: 'Verifikasi Data Contoh Wali' })
  await review.getByLabel('Peran yang dicocokkan').selectOption('principal')
  for (const box of await review.getByRole('checkbox').all()) await box.check()
  await review.getByRole('button', { name: 'Identitas cocok, lanjut ke langkah 2' }).click()
  await review.getByRole('checkbox', { name: /Saya yakin mengaktifkan akun ini sebagai Kepala Sekolah/ }).check()
  await review.getByRole('button', { name: 'Aktifkan akun' }).click()
  await expect(page.getByText(/aktif sebagai Kepala Sekolah/)).toBeVisible()
  await expect(page.getByRole('link', { name: /Tautkan ke data/ })).toHaveCount(0)
})

test('non-administrators do not see the registrant bell', async ({ page }) => {
  const calls = await setup(page, 'teacher')
  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: 'Akun', exact: true }).first()).toBeAttached()
  await expect(page.getByRole('button', { name: /Notifikasi pendaftar/ })).toHaveCount(0)
  expect(calls.some(call => call.path === 'list_pending_school_accounts')).toBe(false)
})

test('a full page of 200 pending accounts is flagged as truncated', async ({ page }) => {
  await setup(page, 'administrator', 199)
  await page.goto('/akun-sekolah')
  await expect(page.getByRole('status').filter({ hasText: 'Menampilkan 200 akun terlama' })).toBeVisible()
  await page.getByLabel('Cari nama atau email').fill('tidak-ada-di-halaman-ini')
  await expect(page.getByText(/Tidak ada akun yang cocok di 200 akun terlama/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Notifikasi pendaftar: 200 akun atau lebih menunggu verifikasi' })).toBeVisible()
})

test('a short pending list shows no truncation notice', async ({ page }) => {
  await setup(page)
  await page.goto('/akun-sekolah')
  await expect(page.getByRole('cell', { name: 'wali-baru@example.test', exact: true })).toBeVisible()
  await expect(page.getByText(/akun terlama/)).toHaveCount(0)
})
