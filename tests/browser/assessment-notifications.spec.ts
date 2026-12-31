import { expect, test, type Page, type Route } from '@playwright/test'

// API tiruan untuk notifikasi asesmen terbit dan jumlah belum dibaca.
// Bukan UAT akun sekolah: perilaku RLS dibuktikan di tests/database.test.mjs.

type Account = { id: string; email: string; role: string }
const parentA: Account = { id: '10000000-0000-4000-8000-0000000000a1', email: 'wali-a@example.test', role: 'parent' }
const parentB: Account = { id: '10000000-0000-4000-8000-0000000000b2', email: 'wali-b@example.test', role: 'parent' }
const admin: Account = { id: '10000000-0000-4000-8000-0000000000c3', email: 'admin@example.test', role: 'administrator' }
const assessmentId = '73000000-0000-4000-8000-00000000a001'
const hiddenAssessmentId = '73000000-0000-4000-8000-00000000a002'

function userOf(account: Account) {
  return { id: account.id, aud: 'authenticated', role: 'authenticated', email: account.email, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
}
function tokenOf(account: Account) {
  return `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: account.id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`
}
function sessionOf(account: Account) {
  return { access_token: tokenOf(account), refresh_token: `refresh-${account.id}`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: userOf(account) }
}

type Row = { id: string; recipient_profile_id: string; category: string; priority: string; title: string; body: string; read_at: string | null; created_at: string; reference_type: string | null; reference_id: string | null; event_key: string }

function rowsFor(account: Account, count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${account.id.slice(-2)}-notification-${index}`,
    recipient_profile_id: account.id,
    category: index === 0 ? 'assessment' : 'announcement',
    priority: 'normal',
    title: index === 0 ? 'Hasil asesmen diterbitkan' : `Data Contoh notifikasi ${index}`,
    body: index === 0 ? 'Guru telah menerbitkan hasil asesmen. Buka asesmen untuk melihat hasil yang tersedia untuk akun Anda.' : 'Data Contoh isi.',
    read_at: null,
    created_at: new Date(Date.UTC(2026, 10, 28, 8, 0, 59 - index)).toISOString(),
    reference_type: index === 0 ? 'assessment' : null,
    reference_id: index === 0 ? assessmentId : null,
    event_key: `event-${index}`,
  }))
}

type Options = {
  rows?: Record<string, Row[]>
  countFailures?: number
  markFailures?: number
  countDelayMs?: Record<string, number>
  pending?: unknown[]
}

async function setup(page: Page, start: Account, options: Options = {}) {
  const accounts = [parentA, parentB, admin]
  const rows = options.rows ?? { [start.id]: rowsFor(start, 30) }
  let countFailures = options.countFailures ?? 0
  let markFailures = options.markFailures ?? 0
  const countCalls: string[] = []

  await page.addInitScript(({ stored }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(stored))
      sessionStorage.setItem('seeded', '1')
    }
  }, { stored: sessionOf(start) })
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    const bearer = (request.headers().authorization ?? '').replace('Bearer ', '')
    let sub = ''
    try { sub = JSON.parse(Buffer.from(bearer.split('.')[1] ?? '', 'base64url').toString()).sub ?? '' } catch { sub = '' }
    const caller = accounts.find(account => account.id === sub)
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })

    if (url.pathname.endsWith('/token')) {
      const { email } = request.postDataJSON()
      const account = accounts.find(item => item.email === email)
      return account ? json(sessionOf(account)) : json({ error: 'invalid_grant' }, 400)
    }
    if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/user')) return caller ? json(userOf(caller)) : json({ message: 'no user' }, 401)
    if (url.pathname.endsWith('/profiles')) return json([{ role: caller?.role ?? 'pending', full_name: 'Data Contoh Pengguna' }])
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/rpc/list_pending_school_accounts')) return json(options.pending ?? [])
    if (url.pathname.endsWith('/rpc/count_unread_notifications')) {
      countCalls.push(caller?.email ?? 'anon')
      const delay = caller ? options.countDelayMs?.[caller.id] ?? 0 : 0
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      if (countFailures > 0) { countFailures -= 1; return json({ message: 'gagal' }, 503) }
      return json((rows[caller?.id ?? ''] ?? []).filter(row => !row.read_at).length)
    }
    if (url.pathname.endsWith('/rpc/mark_notification_read')) {
      if (markFailures > 0) { markFailures -= 1; return route.abort() }
      const { target_id: targetId } = request.postDataJSON()
      const row = (rows[caller?.id ?? ''] ?? []).find(item => item.id === targetId)
      if (!row) return json({ message: 'Notification not found' }, 404)
      row.read_at = '2026-11-28T09:30:00.000Z'
      return json(row)
    }
    if (url.pathname.endsWith('/notifications')) {
      const start = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 26)
      return json((rows[caller?.id ?? ''] ?? []).slice(start, start + limit))
    }
    if (url.pathname.endsWith('/assessments')) {
      const id = url.searchParams.get('id')
      const header = { id: assessmentId, title: 'Data Contoh Asesmen Pecahan', assessment_type: 'formative', held_on: '2026-11-28', maximum_score: 10, class_name: 'Data Contoh Kelas 4', subject_name: 'Matematika', status: 'published', revision: 9, student_count: 1, graded_count: 1 }
      if (id === `eq.${assessmentId}`) return json([header])
      if (id) return json([]) // tidak tersedia atau izin sudah dicabut: RLS mengembalikan nol baris
      return json([header])
    }
    if (url.pathname.endsWith('/assessment_results')) {
      if (url.searchParams.get('assessment_id') === `eq.${assessmentId}`) return json([{ id: 'result-1', student_code: 'DC-01', student_name: 'Data Contoh Anak', score: 8, feedback: 'Data Contoh umpan balik', revision: 1 }])
      return json([])
    }
    // Halaman lain (dashboard, pengumuman) tidak relevan untuk spec ini: kosongkan.
    return url.pathname.includes('/rpc/') ? json({ message: 'Tidak tersedia di API tiruan' }, 404) : json([])
  })
  return { rows, countCalls }
}

// Desktop: nama tautan "Notifikasi, N belum dibaca". Ponsel: tombol "Lainnya" tetap bernama
// "Lainnya" dan jumlahnya menjadi deskripsi (aria-describedby).
async function expectUnread(page: Page, mobile: boolean, pattern: RegExp) {
  const control = unreadControl(page, mobile)
  if (mobile) await expect(control).toHaveAccessibleDescription(pattern)
  else await expect(control).toHaveAccessibleName(pattern)
}

function unreadControl(page: Page, mobile: boolean) {
  return mobile
    ? page.getByRole('navigation', { name: 'Navigasi cepat' }).getByRole('button', { name: 'Lainnya', exact: true })
    : page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: /^Notifikasi/ })
}

test('assessment notification opens the authorized assessment and counts every unread row', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await setup(page, parentA)
  await page.goto('/notifikasi')
  await expect(page.getByRole('heading', { name: 'Pusat notifikasi' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(25)
  await expectUnread(page, mobile, /Notifikasi, 30 belum dibaca/)
  await expect(unreadControl(page, mobile).getByText('30')).toBeVisible()

  const notice = page.getByRole('article').filter({ hasText: 'Hasil asesmen diterbitkan' })
  await expect(notice).not.toContainText('Data Contoh Anak')
  await notice.getByRole('link', { name: 'Lihat asesmen' }).click()
  await expect(page).toHaveURL(new RegExp(`/asesmen\\?asesmen=${assessmentId}`))
  await expect(page.getByText('Data Contoh Asesmen Pecahan')).toBeVisible()
  await expect(page.getByText('Data Contoh Anak')).toBeVisible()
})

test('an unavailable or revoked assessment reference reveals nothing', async ({ page }) => {
  await setup(page, parentA)
  await page.goto(`/asesmen?asesmen=${hiddenAssessmentId}`)
  await expect(page.getByText('Asesmen tidak tersedia untuk akun ini.')).toBeVisible()
  await expect(page.getByText('Data Contoh Asesmen Pecahan')).toHaveCount(0)
  await expect(page.getByText('Data Contoh Anak')).toHaveCount(0)
})

test('marking read updates the count only after the save succeeds', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await setup(page, parentA, { markFailures: 1 })
  await page.goto('/notifikasi')
  await expectUnread(page, mobile, /30 belum dibaca/)
  const notice = page.getByRole('article').filter({ hasText: 'Hasil asesmen diterbitkan' })
  await notice.getByRole('button', { name: 'Tandai sudah dibaca' }).click()
  await expect(page.getByText(/belum tersimpan/)).toBeVisible()
  await expectUnread(page, mobile, /30 belum dibaca/)
  await notice.getByRole('button', { name: 'Tandai sudah dibaca' }).click()
  await expect(page.getByText(/ditandai sudah dibaca/)).toBeVisible()
  await expectUnread(page, mobile, /29 belum dibaca/)
})

test('a failed count is distinguished from zero and recovers on retry', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await setup(page, parentA, { countFailures: 1, rows: { [parentA.id]: [] } })
  await page.goto('/notifikasi')
  const control = unreadControl(page, mobile)
  await expectUnread(page, mobile, /jumlah belum dibaca gagal dimuat/)
  await expect(control.getByText('!')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expectUnread(page, mobile, /tidak ada yang belum dibaca/)
  await expect(control.getByText('!')).toHaveCount(0)
})

test('a slow count from the previous account never shows after switching accounts', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  const state = await setup(page, parentA, {
    rows: { [parentA.id]: rowsFor(parentA, 7), [parentB.id]: rowsFor(parentB, 2) },
    countDelayMs: { [parentA.id]: 2500 },
  })
  await page.goto('/akun')
  await expect.poll(() => state.countCalls.length).toBeGreaterThan(0) // permintaan akun A sedang tertunda
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Masuk' }).first()).toBeVisible()
  await page.getByRole('link', { name: 'Masuk' }).first().click()
  await page.getByLabel('Email').click()
  await page.getByLabel('Email').fill(parentB.email)
  await page.getByLabel('Kata sandi').fill('kata-sandi-contoh')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await page.waitForURL('**/dashboard') // navigasi SPA, tanpa memuat ulang halaman
  await expectUnread(page, mobile, /2 belum dibaca/)
  await page.waitForTimeout(3000) // respons lambat akun A selesai di sini
  await expectUnread(page, mobile, /2 belum dibaca/)
  expect(state.countCalls).toContain(parentA.email)
})

test('administrator keeps the registrant bell separate from the unread count', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile'
  await setup(page, admin, {
    rows: { [admin.id]: rowsFor(admin, 3) },
    pending: [{ profile_id: '10000000-0000-4000-8000-0000000000d4', email: 'pendaftar@example.test', full_name: 'Data Contoh Pendaftar', requested_role: 'parent', verified_role: null, created_at: '2026-11-28T08:00:00Z' }],
  })
  await page.goto('/notifikasi')
  const bell = page.getByRole('button', { name: /Notifikasi pendaftar: 1 akun menunggu verifikasi/ })
  await expect(bell).toBeVisible()
  await expectUnread(page, mobile, /3 belum dibaca/)
  await bell.click()
  await expect(page.getByRole('region', { name: 'Pendaftar menunggu verifikasi' })).toContainText('Data Contoh Pendaftar')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Pendaftar menunggu verifikasi' })).toHaveCount(0)
})
