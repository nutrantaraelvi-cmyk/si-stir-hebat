import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000061'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'guru@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user,
}
const heldOn = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' })
type Change = { id: string; status: string; revision: number; reason: string }

/** Server tiruan dengan aturan record_attendance: satu revisi basi menolak seluruh kiriman. */
async function openAttendance(page: Page, { sessionsFail = false } = {}) {
  const records = ['Satu', 'Dua', 'Tiga'].map((name, index) => ({
    id: `record-${index + 1}`, session_id: 'session-one', student_code: `TEST_${index + 1}`, student_name: `Data Contoh ${name}`,
    status: null as string | null, revision: 0, updated_by: null as string | null,
  }))
  const server = { records, down: false }
  const tables: Record<string, unknown> = {
    profiles: [{ id: userId, full_name: 'Data Contoh Guru', role: 'teacher' }],
    attendance_sessions: [{ id: 'session-one', class_id: 'class-one', held_on: heldOn }],
    attendance_records: records,
    school_classes: [{ id: 'class-one', name: 'Data Contoh 1A', academic_year_id: 'year-one', is_active: true }],
    academic_years: [{ id: 'year-one', name: 'Data Contoh 2026/2027' }],
    teachers: [{ id: 'teacher-one' }],
    teacher_assignments: [{ teacher_id: 'teacher-one', class_id: 'class-one', subject_id: 'subject-one' }],
    subjects: [{ id: 'subject-one' }],
  }
  await page.addInitScript(stored => { localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(stored)) }, session)
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
  await page.route('https://school-abc.supabase.co/**', route => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? ''
    if (name === 'user') return route.fulfill({ json: { user } })
    if (name === 'count_unread_notifications') return route.fulfill({ json: 0 })
    if (name === 'record_attendance') {
      if (server.down) return route.fulfill({ status: 503, body: '<html>503 Service Unavailable</html>' })
      const changes = route.request().postDataJSON().changes as Change[]
      const row = (change: Change) => records.find(record => record.id === change.id)!
      if (changes.some(change => row(change).revision !== change.revision)) {
        return route.fulfill({ status: 409, json: { code: '40001', message: 'Attendance was modified by another request' } })
      }
      for (const change of changes) Object.assign(row(change), { status: change.status, revision: change.revision + 1, updated_by: userId })
      return route.fulfill({ json: changes.length })
    }
    if (name === 'attendance_sessions' && sessionsFail) return route.fulfill({ status: 500, json: { code: 'XX000', message: 'internal error' } })
    return route.fulfill({ json: tables[name] ?? [] })
  })
  await page.goto('/absensi')
  return server
}

const status = (page: Page, name: string) => page.getByLabel(`Status Data Contoh ${name}`, { exact: true })
const queue = (page: Page) => page.getByRole('region', { name: 'Absensi di perangkat ini' })
async function save(page: Page) {
  await page.getByRole('button', { name: 'Simpan absensi', exact: true }).click()
  await page.getByRole('button', { name: 'Ya, simpan absensi' }).click()
}

test('tanda yang belum disimpan tetap ada setelah antrean luring terkirim', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('1 perubahan · Belum tersinkron')
  await status(page, 'Dua').selectOption('sick')
  await context.setOffline(false)

  await expect(page.getByText('1 antrean absensi berhasil dikirim.')).toBeVisible()
  await expect(page.getByText('Hadir: 1')).toBeVisible()
  await expect(status(page, 'Dua')).toHaveValue('sick')
  await save(page)
  await expect(page.getByText('1 catatan kehadiran berhasil disimpan.')).toBeVisible()
  expect(server.records.map(record => record.status)).toEqual(['present', 'sick', null])
})

test('beberapa kali simpan luring pada sesi yang sama terkirim lengkap dengan tanda terbaru', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('1 perubahan')
  await status(page, 'Satu').selectOption('absent')
  await status(page, 'Dua').selectOption('sick')
  await save(page)
  await expect(queue(page).getByRole('listitem')).toHaveCount(1)
  await expect(queue(page)).toContainText('2 perubahan · Belum tersinkron')
  await context.setOffline(false)

  await expect(page.getByText('1 antrean absensi berhasil dikirim.')).toBeVisible()
  await expect(queue(page).getByText('Konflik')).toHaveCount(0)
  expect(server.records.map(record => record.status)).toEqual(['absent', 'sick', null])
})

test('satu siswa yang diubah guru lain tidak menahan siswa lain', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await status(page, 'Dua').selectOption('sick')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('2 perubahan')
  Object.assign(server.records[0], { status: 'excused', revision: 1, updated_by: 'guru-lain' })
  await context.setOffline(false)

  await expect(queue(page)).toContainText('1 perubahan · Konflik: data sudah diubah di perangkat lain')
  expect(server.records.map(record => record.status)).toEqual(['excused', 'sick', null])
  await expect(page.getByText('Tanda untuk Data Contoh Satu tidak dipakai', { exact: false })).toBeVisible()
  await expect(status(page, 'Satu')).toHaveValue('excused')
  await expect(status(page, 'Dua')).toHaveValue('sick')
})

test('kiriman yang seluruhnya bentrok tetap memuat ulang daftar', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('Belum tersinkron')
  Object.assign(server.records[0], { status: 'excused', revision: 1, updated_by: 'guru-lain' })
  await context.setOffline(false)

  await expect(queue(page)).toContainText('Konflik')
  const notice = page.getByText('Tanda untuk Data Contoh Satu tidak dipakai', { exact: false })
  await expect(notice).toBeVisible()
  await expect(status(page, 'Satu')).toHaveValue('excused')
  await status(page, 'Satu').selectOption('present')
  await expect(notice).toHaveCount(0)
})

test('simpan yang bentrok saat daring tidak membuang tanda siswa lain', async ({ page }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await status(page, 'Dua').selectOption('sick')
  Object.assign(server.records[0], { status: 'excused', revision: 1, updated_by: 'guru-lain' })
  await save(page)

  await expect(page.getByRole('alert').filter({ hasText: 'belum ada yang tersimpan' })).toBeVisible()
  await expect(page.getByText('Tanda untuk Data Contoh Satu tidak dipakai', { exact: false })).toBeVisible()
  await expect(status(page, 'Satu')).toHaveValue('excused')
  await expect(status(page, 'Dua')).toHaveValue('sick')
  await save(page)
  await expect(page.getByText('1 catatan kehadiran berhasil disimpan.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(server.records.map(record => record.status)).toEqual(['excused', 'sick', null])
})

test('koreksi yang belum disimpan tidak menimpa perubahan guru lain', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Dua').selectOption('present')
  await save(page)
  await expect(page.getByText('1 catatan kehadiran berhasil disimpan.')).toBeVisible()

  await status(page, 'Satu').selectOption('present')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('Belum tersinkron')
  await status(page, 'Dua').selectOption('sick')
  await page.getByLabel('Alasan koreksi Data Contoh Dua', { exact: true }).fill('Data Contoh izin wali')
  await status(page, 'Tiga').selectOption('sick')
  Object.assign(server.records[1], { status: 'absent', revision: 2, updated_by: 'guru-lain' })
  await context.setOffline(false)

  await expect(page.getByText('Tanda untuk Data Contoh Dua tidak dipakai', { exact: false })).toBeVisible()
  await expect(status(page, 'Dua')).toHaveValue('absent')
  await expect(status(page, 'Tiga')).toHaveValue('sick')
  await save(page)
  await expect(page.getByText('1 catatan kehadiran berhasil disimpan.')).toBeVisible()
  await expect(page.getByText('tidak dipakai', { exact: false })).toHaveCount(0)
  expect(server.records.map(record => record.status)).toEqual(['present', 'absent', 'sick'])
})

test('gangguan server membuat antrean menunggu dan dapat dikirim ulang', async ({ page, context }) => {
  const server = await openAttendance(page)
  await status(page, 'Satu').selectOption('present')
  await context.setOffline(true)
  await save(page)
  await expect(queue(page)).toContainText('Belum tersinkron')
  server.down = true
  await context.setOffline(false)
  await expect(page.getByText('Antrean belum terkirim dan tetap tersimpan di perangkat ini.', { exact: false })).toBeVisible()
  await expect(queue(page)).toContainText('Belum tersinkron')

  server.down = false
  await queue(page).getByRole('button', { name: 'Kirim sekarang' }).click()
  await expect(page.getByText('1 antrean absensi berhasil dikirim.')).toBeVisible()
  expect(server.records[0].status).toBe('present')
})

test('antrean tetap terlihat saat daftar sesi gagal dimuat', async ({ page }) => {
  await page.addInitScript(([key, value]) => { localStorage.setItem(key, value) }, [`si-stir:absensi-offline:${userId}`, JSON.stringify([{
    id: 'entry-one', sessionId: 'session-one', sessionLabel: 'Data Contoh 1A', changes: [{ id: 'record-1', status: 'present', revision: 0, reason: '' }],
    queuedAt: '2026-12-25T01:00:00.000Z', state: 'conflict',
  }])])
  await openAttendance(page, { sessionsFail: true })
  await expect(page.getByText('Absensi belum dapat dimuat.', { exact: false })).toBeVisible()
  await expect(queue(page)).toContainText('Data Contoh 1A')
})
