import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000001'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'akun-uji@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user,
}

type Row = Record<string, unknown> & { id: string; status: string }

// Satu "database" tiruan dipakai bersama oleh admin dan kepala sekolah agar alur lintas peran teruji.
async function boot(page: Page, roleRef: { role: string }, rows: Row[]) {
  const calls: { path: string; body: unknown }[] = []
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.addInitScript(({ session }) => {
    if (!sessionStorage.getItem('fixture-initialized')) {
      localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(session))
      sessionStorage.setItem('fixture-initialized', 'true')
    }
  }, { session })
  await page.route('https://school-abc.supabase.co/**', route => {
    const request = route.request()
    const url = new URL(request.url())
    const body = request.postDataJSON?.() ?? null
    calls.push({ path: url.pathname, body })
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
    if (url.pathname.endsWith('/token')) return json(session)
    if (url.pathname.endsWith('/user')) return json({ user })
    if (url.pathname.endsWith('/profiles')) return json([{ id: userId, full_name: 'Pengguna Uji', role: roleRef.role }])
    if (url.pathname.endsWith('/deletion_requests') && request.method() === 'POST') {
      const input = body as Record<string, string>
      rows.unshift({ id: `40000000-0000-4000-8000-00000000000${rows.length + 1}`, ...input, status: 'pending', decision_note: '', execution_note: '', decided_at: null, executed_at: null, created_at: '2026-12-23T03:00:00Z' })
      return route.fulfill({ status: 201 })
    }
    if (url.pathname.endsWith('/deletion_requests')) {
      const filter = url.searchParams.get('status')
      const allowed = filter?.startsWith('in.(') ? filter.slice(4, -1).split(',') : null
      return json(allowed ? rows.filter(row => allowed.includes(row.status)) : rows)
    }
    if (url.pathname.endsWith('/rpc/decide_deletion_request')) {
      const input = body as { target_id: string; approved: boolean; note: string }
      const row = rows.find(item => item.id === input.target_id)
      if (roleRef.role !== 'principal') return json({ code: '42501', message: 'denied' }, 403)
      if (!row || row.status !== 'pending') return json({ code: '40001', message: 'changed' }, 409)
      Object.assign(row, { status: input.approved ? 'approved' : 'rejected', decision_note: input.note, decided_at: '2026-12-23T04:00:00Z' })
      return route.fulfill({ status: 204 })
    }
    if (url.pathname.endsWith('/rpc/execute_deletion_request')) {
      const input = body as { target_id: string; note: string }
      const row = rows.find(item => item.id === input.target_id)
      if (roleRef.role !== 'administrator') return json({ code: '42501', message: 'denied' }, 403)
      if (!row || row.status !== 'approved') return json({ code: '40001', message: 'changed' }, 409)
      Object.assign(row, { status: 'executed', execution_note: input.note, executed_at: '2026-12-23T05:00:00Z' })
      return route.fulfill({ status: 204 })
    }
    if (url.pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if (request.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' } })
    return json([])
  })
  return calls
}

test('admin records a request, the principal approves it, and the admin records execution', async ({ page }) => {
  const roleRef = { role: 'administrator' }
  const rows: Row[] = []
  const calls = await boot(page, roleRef, rows)

  await page.goto('/penghapusan-data')
  await expect(page.getByRole('heading', { level: 1, name: 'Permintaan penghapusan data' })).toBeVisible()
  await expect(page.getByText('Tidak ada permintaan yang menunggu keputusan atau pelaksanaan.')).toBeVisible()
  await page.getByRole('button', { name: 'Catat permintaan' }).click()
  await expect(page.getByRole('alert')).toHaveText('Tulis nama pemohon.')
  await page.getByLabel('Nama pemohon').fill('Data Contoh Wali')
  await page.getByLabel('Jenis data').selectOption('student')
  await page.getByLabel('Data yang diminta dihapus').fill('Data Contoh foto kegiatan murid')
  await page.getByLabel('Alasan').fill('Data Contoh wali menarik izin publikasi')
  await page.getByRole('button', { name: 'Catat permintaan' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Kepala sekolah akan diberi tahu' })).toBeVisible()
  await expect(page.getByText('Menunggu keputusan kepala sekolah.')).toBeVisible()
  expect(calls.some(call => call.path.endsWith('/rpc/decide_deletion_request'))).toBe(false)

  roleRef.role = 'principal'
  await page.reload()
  await expect(page.getByText('Keputusan kepala sekolah')).toBeVisible()
  await page.getByRole('button', { name: 'Setujui' }).click()
  await expect(page.getByRole('alert')).toHaveText('Tulis catatan, minimal 3 karakter.')
  await page.getByLabel('Catatan keputusan').fill('Disetujui sesuai surat wali')
  await page.getByRole('button', { name: 'Setujui' }).click()
  const dialog = page.getByRole('dialog', { name: 'Setujui penghapusan data?' })
  await dialog.getByRole('button', { name: 'Ya, setujui' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Permintaan disetujui' })).toBeVisible()
  await expect(page.getByText('Tidak ada permintaan yang menunggu keputusan.')).toBeVisible()

  roleRef.role = 'administrator'
  await page.reload()
  await expect(page.getByText('Catatan kepala sekolah:')).toBeVisible()
  await page.getByLabel('Catatan pelaksanaan').fill('Foto dihapus dari arsip kegiatan 23 Desember')
  await page.getByRole('button', { name: 'Catat pelaksanaan' }).click()
  await page.getByRole('dialog', { name: 'Catat pelaksanaan penghapusan?' }).getByRole('button', { name: 'Ya, catat' }).click()
  await expect(page.getByRole('status').filter({ hasText: /^Pelaksanaan penghapusan tercatat\.$/ })).toBeVisible()
  await page.getByRole('button', { name: 'Semua riwayat' }).click()
  await expect(page.getByText('Sudah dilaksanakan')).toBeVisible()
  expect(rows[0]).toMatchObject({ status: 'executed', decision_note: 'Disetujui sesuai surat wali' })
})

test('principal dashboard links decisions, monitoring pages, and the audit log', async ({ page }) => {
  await boot(page, { role: 'principal' }, [])
  await page.goto('/dashboard')
  const main = page.getByRole('main')
  for (const name of ['Penghapusan data', 'Jurnal mengajar', '7 Kebiasaan', 'Data sekolah', 'Audit log']) {
    await expect(main.getByRole('link', { name: new RegExp(name) }).first()).toBeVisible()
  }
})
