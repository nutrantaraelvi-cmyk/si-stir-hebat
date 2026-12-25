import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000031'
const teacherId = '10000000-0000-4000-8000-000000000032'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'admin@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
}

async function setup(page: Page, role: string, { lastActivity }: { lastActivity?: number } = {}) {
  const calls: { path: string; body?: unknown; search?: string }[] = []
  await page.addInitScript(({ storedSession, activity }) => {
    localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(storedSession))
    if (activity) localStorage.setItem('si-stir:last-activity', String(activity))
  }, { storedSession: session, activity: lastActivity ?? null })
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    const body = request.method() === 'POST' ? request.postDataJSON() : undefined
    calls.push({ path: url.pathname, body, search: url.search })
    if (url.pathname.endsWith('/user')) return json({ user })
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/profiles')) return json([{ role, full_name: 'Data Contoh Admin' }])
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/rpc/audit_actor_names')) return json([{ id: teacherId, full_name: 'Data Contoh Guru' }, { id: userId, full_name: 'Data Contoh Admin' }])
    if (url.pathname.endsWith('/rpc/admin_revoke_sessions')) return json(2)
    if (url.pathname.endsWith('/rpc/list_pending_school_accounts')) return json([])
    // Kartu profil guru di /akun membaca registri sendiri; di sini akun belum ditautkan.
    if (url.pathname.endsWith('/teachers')) return json([])
    if (url.pathname.endsWith('/audit_log')) return json([
      { module: 'keamanan', action: 'login', record_id: null, actor_id: teacherId, occurred_at: '2026-11-25T01:00:00Z' },
      { module: 'peran', action: 'pending → teacher', record_id: teacherId, actor_id: userId, occurred_at: '2026-11-24T01:00:00Z' },
    ])
    if (url.pathname.endsWith('/client_errors')) return json([
      { id: 7, message: 'Gagal memuat data [email]', path: '/materi/:id', source: 'promise', created_at: '2026-12-24T16:30:00Z' },
    ])
    if (url.pathname.endsWith('/announcements')) return json([])
    if (url.pathname.endsWith('/rpc/dashboard_overview')) return json({ message: 'Unavailable' }, 503)
    // Jumlah belum dibaca di navigasi; tidak diuji di spec ini.
    if (url.pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })
    throw new Error(`Permintaan Supabase tidak dikenal: ${request.method()} ${url.pathname}`)
  })
  return calls
}

test('administrator reads the audit log and revokes a teacher session after confirming', async ({ page }) => {
  const calls = await setup(page, 'administrator')
  await page.goto('/audit')
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible()
  const loginRow = page.getByRole('row').filter({ hasText: 'Masuk' })
  await expect(loginRow).toContainText('Data Contoh Guru')
  await expect(page.getByRole('row').filter({ hasText: 'Perubahan peran' })).toContainText('pending → teacher')
  await loginRow.getByRole('button', { name: 'Cabut sesi akun ini' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Data Contoh Guru')
  expect(calls.some(call => call.path.endsWith('/rpc/admin_revoke_sessions'))).toBe(false)
  await dialog.getByRole('button', { name: 'Cabut sesi' }).click()
  await expect(page.getByRole('status').filter({ hasText: '2 sesi milik Data Contoh Guru dicabut' })).toBeVisible()
  expect(calls.find(call => call.path.endsWith('/rpc/admin_revoke_sessions'))?.body).toEqual({ target: teacherId })
})

test('administrator reads browser errors with masked text in school time', async ({ page }) => {
  const calls = await setup(page, 'administrator')
  await page.goto('/audit')
  const errors = page.getByRole('region', { name: 'Galat aplikasi' })
  const row = errors.getByRole('row').filter({ hasText: '/materi/:id' })
  await expect(row).toContainText('Gagal memuat data [email]')
  await expect(row).toContainText('Permintaan data')
  await expect(row).toContainText('25 Des 2026') // 16.30 UTC = 00.30 WITA hari berikutnya
  const request = calls.find(call => call.path.endsWith('/client_errors'))
  expect(new URLSearchParams(request?.search).get('select')).toBe('id,message,path,source,created_at')
})

test('principal reads the audit log without browser errors', async ({ page }) => {
  const calls = await setup(page, 'principal')
  await page.goto('/audit')
  await expect(page.getByRole('row').filter({ hasText: 'Perubahan peran' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Galat aplikasi' })).toHaveCount(0)
  expect(calls.some(call => call.path.endsWith('/client_errors'))).toBe(false)
})

for (const role of ['teacher', 'parent', 'pending']) {
  test(`${role} cannot open the audit log and sends no audit request`, async ({ page }) => {
    const calls = await setup(page, role)
    await page.goto('/audit')
    await expect(page.getByText('Audit log hanya tersedia untuk administrator dan kepala sekolah.')).toBeVisible()
    expect(calls.some(call => call.path.endsWith('/audit_log'))).toBe(false)
    await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0)
  })
}

test('signing out of every device records the event before a global sign-out', async ({ page }) => {
  const calls = await setup(page, 'teacher')
  await page.goto('/akun')
  await page.getByRole('button', { name: 'Keluar dari semua perangkat' }).click()
  await expect.poll(() => calls.some(call => call.path.endsWith('/logout'))).toBe(true)
  const auditIndex = calls.findIndex(call => call.path.endsWith('/rpc/record_auth_event'))
  const logout = calls.findIndex(call => call.path.endsWith('/logout'))
  expect(calls[auditIndex]?.body).toEqual({ event: 'logout_all' })
  expect(auditIndex).toBeLessThan(logout)
  expect(calls[logout].search).toContain('scope=global')
})

test('an idle session warns first, can be kept, and signs out once the limit passes', async ({ page }) => {
  await setup(page, 'teacher', { lastActivity: Date.now() - 29.5 * 60 * 1000 })
  await page.goto('/akun')
  const warning = page.getByRole('alertdialog', { name: 'Sesi hampir berakhir' })
  await expect(warning).toBeVisible()
  await warning.getByRole('button', { name: 'Tetap masuk' }).click()
  await expect(warning).toHaveCount(0)

  await page.evaluate(() => localStorage.setItem('si-stir:last-activity', String(Date.now() - 31 * 60 * 1000)))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText('Sesi berakhir karena tidak ada aktivitas selama 30 menit.')).toBeVisible()
})

test('the idle warning stays usable above an open confirm dialog', async ({ page }) => {
  await setup(page, 'administrator')
  await page.goto('/audit')
  await page.getByRole('button', { name: 'Cabut sesi akun ini' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()

  await page.evaluate(() => {
    localStorage.setItem('si-stir:last-activity', String(Date.now() - 29.5 * 60 * 1000))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const warning = page.getByRole('alertdialog', { name: 'Sesi hampir berakhir' })
  await warning.getByRole('button', { name: 'Tetap masuk' }).click({ timeout: 5000 })
  await expect(warning).toHaveCount(0)
  await expect(dialog).toBeVisible()
})

test('a background token refresh keeps the open page mounted', async ({ page }) => {
  await setup(page, 'teacher')
  await page.goto('/akun')
  await expect(page.locator('dd', { hasText: user.email })).toBeVisible()

  // Tandai node judul dan catat bila layar pemeriksaan 2FA sempat tampil. Remount
  // halaman mengganti node itu dengan node baru tanpa tanda (dan isian formulir hilang).
  await page.evaluate(() => {
    const marked = document.getElementById('account-title') as HTMLElement & { keptAcrossRefresh?: boolean }
    marked.keptAcrossRefresh = true
    const seen = window as Window & { gateShown?: boolean }
    new MutationObserver(() => {
      if (document.body.textContent?.includes('Memeriksa keamanan sesi')) seen.gateShown = true
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })

  // Jalur yang sama dengan perpanjangan token dari tab lain di supabase-js: sesi baru
  // ditulis ke storage lalu diumumkan lewat BroadcastChannel. Email baru hanya penanda
  // bahwa aplikasi sudah memakai sesi baru.
  const refreshedUser = { ...user, email: 'admin-diperbarui@example.test' }
  const refreshed = {
    ...session,
    access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 7200 })).toString('base64url')}.test-signature-refreshed`,
    expires_at: Math.floor(Date.now() / 1000) + 7200,
    user: refreshedUser,
  }
  await page.evaluate(next => {
    localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(next))
    new BroadcastChannel('sb-school-abc-auth-token').postMessage({ event: 'TOKEN_REFRESHED', session: next })
  }, refreshed)

  await expect(page.locator('dd', { hasText: refreshedUser.email })).toBeVisible()
  expect(await page.evaluate(() => ({
    kept: (document.getElementById('account-title') as (HTMLElement & { keptAcrossRefresh?: boolean }) | null)?.keptAcrossRefresh === true,
    gateShown: (window as Window & { gateShown?: boolean }).gateShown === true,
  }))).toEqual({ kept: true, gateShown: false })
})

// Migration 20261224090000: database menolak semua permintaan data dari akun
// ber-2FA selama sesinya masih aal1. Navigasi di luar gerbang 2FA harus membaca
// peran lagi setelah sesi naik ke aal2, tanpa memuat ulang halaman.
test('header reloads the role after the session upgrades to aal2', async ({ page }) => {
  const tokenFor = (aal: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', aal, amr: [{ method: 'password', timestamp: 1 }], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig-${aal}`
  const enrolledUser = { ...user, factors: [{ id: 'factor-1', factor_type: 'totp', status: 'verified', friendly_name: 'Uji', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }] }
  const aal1 = { ...session, access_token: tokenFor('aal1'), user: enrolledUser }
  await page.addInitScript(stored => localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(stored)), aal1)
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', async route => {
    const url = new URL(route.request().url())
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (url.pathname.endsWith('/user')) return json(enrolledUser)
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if ((route.request().headers().authorization ?? '').includes('sig-aal1')) return json({ code: '42501', message: 'mfa_required' }, 403)
    if (url.pathname.endsWith('/profiles')) return json([{ role: 'administrator', full_name: 'Data Contoh Admin' }])
    if (url.pathname.endsWith('/rpc/list_pending_school_accounts')) return json([])
    if (url.pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })
    if (url.pathname.endsWith('/teachers')) return json([])
    if (url.pathname.endsWith('/rpc/dashboard_overview')) return json({ message: 'Unavailable' }, 503)
    if (url.pathname.endsWith('/announcements')) return json([])
    return json([])
  })
  await page.goto('/akun')
  await expect(page.getByText('Akun ini dilindungi verifikasi dua langkah.')).toBeVisible()
  const nav = page.getByRole('banner')
  await expect(nav.getByRole('link', { name: 'Data sekolah', exact: true })).toHaveCount(0)

  const aal2 = { ...aal1, access_token: tokenFor('aal2') }
  await page.evaluate(next => {
    localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(next))
    new BroadcastChannel('sb-school-abc-auth-token').postMessage({ event: 'MFA_CHALLENGE_VERIFIED', session: next })
  }, aal2)
  await expect(nav.getByRole('link', { name: 'Data sekolah', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Notifikasi pendaftar/ })).toBeVisible()
})
