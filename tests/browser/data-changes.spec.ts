import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000001'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'akun-uji@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user,
}

type Request = Record<string, unknown> & { id: string; status: string; revision: number; field: string }

async function boot(page: Page, role: string, seed: Request[] = []) {
  const requests = [...seed]
  const calls: { path: string; body: unknown }[] = []
  let studentName = 'Data Contoh Murid'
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
    if (url.pathname.endsWith('/profiles')) return json([{ id: userId, full_name: 'Pengguna Uji', role }])
    if (url.pathname.endsWith('/students')) return json(role === 'student' ? [{ id: 'student-own', code: 'SISWA_07', name: studentName }] : [])
    if (url.pathname.endsWith('/student_data_change_requests')) {
      const visible = url.searchParams.get('status') === 'eq.submitted' ? requests.filter(item => item.status === 'submitted') : requests
      return json(visible.map(item => ({ ...item, students: { name: studentName, code: 'SISWA_07' } })))
    }
    if (url.pathname.endsWith('/rpc/submit_student_data_change')) {
      const input = body as { target_field: string; requested: string; reason: string }
      if (requests.some(item => item.field === input.target_field && item.status === 'submitted')) return json({ code: '23505', message: 'duplicate' }, 409)
      const created: Request = {
        id: `30000000-0000-4000-8000-00000000000${requests.length + 1}`, student_id: 'student-own', field: input.target_field,
        current_value: input.target_field === 'name' ? studentName : '', requested_value: input.requested, reason: input.reason,
        status: 'submitted', review_note: '', reviewed_at: null, revision: 0, created_at: '2026-11-29T03:00:00Z',
      }
      requests.unshift(created)
      return json(created)
    }
    if (url.pathname.endsWith('/rpc/cancel_student_data_change') || url.pathname.endsWith('/rpc/review_student_data_change')) {
      const input = body as { target_id: string; expected_revision: number; decision?: string; note?: string }
      const item = requests.find(entry => entry.id === input.target_id)
      if (!item || item.status !== 'submitted' || item.revision !== input.expected_revision) return json({ code: '40001', message: 'changed' }, 409)
      item.status = input.decision ?? 'cancelled'
      item.revision += 1
      if (input.decision) { item.review_note = input.note ?? ''; item.reviewed_at = '2026-11-29T04:00:00Z' }
      if (input.decision === 'approved' && item.field === 'name') studentName = String(item.requested_value)
      return json(item)
    }
    if (url.pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })
    if (url.pathname.endsWith('/rpc/record_auth_event')) return route.fulfill({ status: 204 })
    if (url.pathname.endsWith('/rpc/guardian_attendance')) return json([])
    if (request.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' } })
    return json([])
  })
  return { calls, requests }
}

test('student submits a name correction from the profile and cancels a second request', async ({ page }) => {
  const { calls } = await boot(page, 'student')
  await page.goto('/akun')
  await page.getByRole('region', { name: 'Kartu muridku' }).getByRole('link', { name: /Ajukan perubahan data/ }).click()
  await expect(page).toHaveURL(/\/perubahan-data$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Ajukan perubahan data' })).toBeVisible()
  await expect(page.getByText('Nama sekarang: Data Contoh Murid')).toBeVisible()
  await expect(page.getByText('Kamu belum pernah mengajukan perubahan data.')).toBeVisible()

  await page.getByLabel('Data yang benar').fill('Data Contoh Muridah')
  await page.getByLabel('Alasan').fill('abc')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(page.getByRole('alert')).toContainText('paling sedikit 5 huruf')
  expect(calls.some(call => call.path.endsWith('/rpc/submit_student_data_change'))).toBe(false)

  await page.getByLabel('Alasan').fill('Data Contoh sesuai akta kelahiran')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Pengajuanmu sudah terkirim' })).toBeVisible()
  expect(calls.find(call => call.path.endsWith('/rpc/submit_student_data_change'))?.body).toEqual({ target_field: 'name', requested: 'Data Contoh Muridah', reason: 'Data Contoh sesuai akta kelahiran' })
  const card = page.getByRole('listitem').filter({ hasText: 'Data Contoh Muridah' })
  await expect(card.getByText('Menunggu', { exact: true })).toBeVisible()
  await expect(page.getByRole('option', { name: 'Nama (sedang diperiksa)' })).toHaveCount(1)

  await page.getByLabel('Data yang ingin diubah').selectOption('class')
  await page.getByLabel('Data yang benar').fill('Data Contoh Kelas 2B')
  await page.getByLabel('Alasan').fill('Data Contoh pindah kelas sejak Juli')
  await page.getByRole('button', { name: 'Kirim pengajuan' }).click()
  const classCard = page.getByRole('listitem').filter({ hasText: 'Data Contoh Kelas 2B' })
  await classCard.getByRole('button', { name: 'Batalkan pengajuan' }).click()
  const dialog = page.getByRole('dialog', { name: 'Batalkan pengajuan?' })
  await dialog.getByRole('button', { name: 'Ya, batalkan' }).click()
  await expect(classCard.getByText('Dibatalkan', { exact: true })).toBeVisible()
  await expect(classCard.getByRole('button', { name: 'Batalkan pengajuan' })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

const pendingName: Request = {
  id: '30000000-0000-4000-8000-0000000000a1', student_id: 'student-own', field: 'name', current_value: 'Data Contoh Murid',
  requested_value: 'Data Contoh Muridah', reason: 'Data Contoh sesuai akta', status: 'submitted', review_note: '',
  reviewed_at: null, revision: 0, created_at: '2026-11-29T03:00:00Z',
}
const pendingOther: Request = { ...pendingName, id: '30000000-0000-4000-8000-0000000000a2', field: 'other', current_value: '', requested_value: 'Data Contoh tanggal lahir 2 Mei', reason: 'Data Contoh salah ketik' }

// Transform yang tertahan di <main> pernah membuat latar dialog setinggi halaman, sehingga
// halaman meloncat ke tengah daftar setiap kali dialog dibuka.
test('confirm dialog fills the screen and holds the page still on a long list', async ({ page }) => {
  const many = Array.from({ length: 12 }, (_, index): Request => ({ ...pendingName, id: `30000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`, requested_value: `Data Contoh Muridah ${index + 1}` }))
  await boot(page, 'administrator', many)
  await page.goto('/perubahan-data')
  const approve = page.getByRole('button', { name: 'Setujui' }).nth(1)
  await approve.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(0)

  await approve.click()
  await expect(page.getByRole('dialog', { name: 'Ganti nama murid?' })).toBeInViewport({ ratio: 1 })
  const screen = await page.evaluate(() => ({ x: 0, y: 0, width: document.documentElement.clientWidth, height: document.documentElement.clientHeight }))
  expect(await page.locator('.confirm-dialog-backdrop').boundingBox()).toEqual(screen)
  const scrollFrom = async (x: number, y: number) => {
    await page.mouse.move(x, y)
    await page.mouse.wheel(0, 300)
    await page.waitForTimeout(250)
    return page.evaluate(() => window.scrollY)
  }
  expect(await scrollFrom(20, 20)).toBe(before)
  // Pembanding: setelah dialog ditutup, gulir yang sama memang menggerakkan halaman.
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await scrollFrom(screen.width / 2, screen.height / 2)).toBeGreaterThan(before)
})

test('administrator rejects with a note and approves a name change after confirming', async ({ page }) => {
  const { calls } = await boot(page, 'administrator', [{ ...pendingName }, { ...pendingOther }])
  await page.goto('/perubahan-data')
  await expect(page.getByRole('heading', { level: 1, name: 'Perubahan data murid' })).toBeVisible()
  const other = page.getByRole('listitem').filter({ hasText: 'Data Contoh tanggal lahir 2 Mei' })
  await expect(other.getByText('Persetujuan tidak mengubah data otomatis.', { exact: false })).toBeVisible()
  await other.getByRole('button', { name: 'Tolak' }).click()
  await expect(other.getByRole('alert')).toContainText('alasan penolakan')
  expect(calls.some(call => call.path.endsWith('/rpc/review_student_data_change'))).toBe(false)
  await other.getByLabel('Catatan untuk murid').fill('Data Contoh tunjukkan akta ke wali kelas')
  await other.getByRole('button', { name: 'Tolak' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Pengajuan ditolak' })).toBeVisible()
  await expect(other).toHaveCount(0)

  const name = page.getByRole('listitem').filter({ hasText: 'Data Contoh Muridah' })
  await expect(name.getByRole('heading', { name: 'Data Contoh Murid · Nama' })).toBeVisible()
  await name.getByRole('button', { name: 'Setujui' }).click()
  const dialog = page.getByRole('dialog', { name: 'Ganti nama murid?' })
  await expect(dialog).toContainText('"Data Contoh Murid" menjadi "Data Contoh Muridah"')
  await dialog.getByRole('button', { name: 'Setujui dan ganti nama' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'nama murid sudah diperbarui' })).toBeVisible()
  await expect(page.getByText('Tidak ada pengajuan yang menunggu.')).toBeVisible()
  expect(calls.filter(call => call.path.endsWith('/rpc/review_student_data_change')).map(call => call.body)).toEqual([
    { target_id: pendingOther.id, expected_revision: 0, decision: 'rejected', note: 'Data Contoh tunjukkan akta ke wali kelas' },
    { target_id: pendingName.id, expected_revision: 0, decision: 'approved', note: '' },
  ])
  await page.getByRole('button', { name: 'Semua riwayat' }).click()
  await expect(page.getByText('Disetujui', { exact: true })).toBeVisible()
  await expect(page.getByText('Ditolak', { exact: true })).toBeVisible()
})

for (const role of ['parent', 'teacher', 'principal']) test(`${role} cannot use data change requests`, async ({ page }) => {
  const { calls } = await boot(page, role)
  await page.goto('/perubahan-data')
  await expect(page.getByText('Halaman ini untuk murid yang mengajukan perubahan data', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim pengajuan' })).toHaveCount(0)
  expect(calls.some(call => call.path.endsWith('/student_data_change_requests') || call.path.includes('student_data_change'))).toBe(false)
  await expect(page.getByRole('link', { name: 'Perubahan data', exact: true })).toHaveCount(0)
})
