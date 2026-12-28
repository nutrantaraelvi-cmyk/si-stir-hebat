import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000001'
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'akun-uji@example.test', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: 4102444800 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user,
}
type Row = Record<string, unknown>
type Tables = Record<string, Row[]>

const keys: Record<string, string> = { teacher_attendance_status_types: 'code', retention_policies: 'category' }
const tables = (): Tables => ({
  grading_settings: [{ id: true, kkm: 75 }],
  school_calendar_events: [
    { id: 'lintas', event_date: '2026-12-28', end_date: '2027-01-02', kind: 'libur', title: 'Data Contoh libur semester', description: '' },
    { id: 'rapat', event_date: '2027-01-11', end_date: null, kind: 'kegiatan', title: 'Data Contoh rapat wali', description: 'Data Contoh keterangan' },
  ],
  teacher_attendance_status_types: [{ code: 'present', label: 'Hadir', is_active: true }],
  teacher_document_types: [],
  retention_policies: [{ category: 'attendance', retention_years: 5, retention_unit: 'academic_years', action: 'delete' }],
})

// Menerapkan filter PostgREST yang dipakai halaman, supaya kueri bulan ikut teruji.
function matches(row: Row, params: URLSearchParams) {
  return [...params].every(([key, expression]) => {
    const filter = /^(eq|gte|lte|lt)\.(.*)$/.exec(expression)
    if (!filter || !(key in row)) return true
    const [, operator, value] = filter
    const actual = row[key]
    if (actual === null) return false
    const text = String(actual)
    return operator === 'eq' ? text === value : operator === 'gte' ? text >= value : operator === 'lte' ? text <= value : text < value
  })
}

async function boot(page: Page, role: string, data: Tables = tables(), failWrites = false) {
  const writes: { method: string; path: string; body: unknown }[] = []
  await page.clock.setFixedTime(new Date('2027-01-05T03:00:00Z'))
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort())
  await page.addInitScript(value => localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(value)), session)
  await page.route('https://school-abc.supabase.co/**', route => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const name = url.pathname.split('/').at(-1) ?? ''
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (name === 'token') return json(session)
    if (name === 'user') return json({ user })
    if (name === 'profiles') return json([{ id: userId, full_name: 'Pengguna Uji', role }])
    if (name === 'count_unread_notifications') return json(0)
    if (name === 'record_auth_event') return route.fulfill({ status: 204 })
    if (method === 'HEAD') return route.fulfill({ status: 200, headers: { 'content-range': '0-0/0' } })
    const deletes = name === 'delete_school_calendar_event'
    if (!deletes && !Object.hasOwn(data, name)) return json([])
    if (method === 'GET') return json(data[name].filter(row => matches(row, url.searchParams)))
    const body = request.postDataJSON() as Row
    writes.push({ method, path: name, body })
    if (failWrites) return json({ code: '42501', message: 'denied' }, 403)
    if (deletes) {
      data.school_calendar_events = data.school_calendar_events.filter(row => row.id !== body.target_id)
      return route.fulfill({ status: 204 })
    }
    if (method === 'POST') {
      const row = { id: `baru-${data[name].length}`, ...body }
      if (keys[name] && data[name].some(item => item[keys[name]] === body[keys[name]])) return json({ code: '23505', message: 'duplicate' }, 409)
      data[name] = [...data[name], row]
      return json(row, 201)
    }
    const target = data[name].find(row => matches(row, url.searchParams))
    if (!target) return json({ code: 'PGRST116', message: '0 rows' }, 406)
    const changed = { ...target, ...body }
    data[name] = data[name].map(row => row === target ? changed : row)
    return json(changed)
  })
  return writes
}

test('administrator menambah, mengubah, dan menghapus agenda', async ({ page }) => {
  const writes = await boot(page, 'administrator')
  await page.goto('/kalender')
  await expect(page.getByRole('heading', { name: 'Januari 2027' })).toBeVisible()
  // Dimulai Desember, masih berlangsung pada Januari.
  await expect(page.getByRole('heading', { name: 'Data Contoh libur semester' })).toBeVisible()
  await expect(page.getByText('Senin, 28 Desember 2026 sampai Sabtu, 2 Januari 2027')).toBeVisible()

  await page.getByRole('button', { name: 'Tambah agenda' }).click()
  await expect(page.getByLabel('Nama agenda')).toBeFocused()
  await page.getByRole('button', { name: 'Simpan agenda' }).click()
  await expect(page.getByRole('alert')).toHaveText('Tulis nama agenda.')
  await page.getByLabel('Nama agenda').fill('Data Contoh pekan literasi')
  await page.getByLabel('Jenis agenda').selectOption('akademik')
  await page.getByLabel('Tanggal mulai').fill('2027-02-08')
  await page.getByLabel('Tanggal selesai').fill('2027-02-01')
  await page.getByRole('button', { name: 'Simpan agenda' }).click()
  await expect(page.getByRole('alert')).toHaveText('Tanggal selesai tidak boleh mendahului tanggal mulai.')
  await page.getByLabel('Tanggal selesai').fill('')
  await page.getByRole('button', { name: 'Simpan agenda' }).click()
  // Agenda bulan lain: kalender berpindah ke bulan itu supaya hasilnya terlihat.
  await expect(page.getByRole('status').filter({ hasText: 'Agenda tersimpan di Februari 2027.' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Data Contoh pekan literasi' })).toBeVisible()
  expect(writes[0]).toEqual({ method: 'POST', path: 'school_calendar_events', body: { event_date: '2027-02-08', end_date: null, kind: 'akademik', title: 'Data Contoh pekan literasi', description: '' } })

  await page.getByRole('button', { name: 'Ubah Data Contoh pekan literasi' }).click()
  await page.getByLabel('Nama agenda').fill('Data Contoh pekan baca')
  await page.getByRole('button', { name: 'Simpan agenda' }).click()
  await expect(page.getByRole('heading', { name: 'Data Contoh pekan baca' })).toBeVisible()

  await page.getByRole('button', { name: 'Hapus Data Contoh pekan baca' }).click()
  await page.getByRole('dialog', { name: 'Hapus agenda ini?' }).getByRole('button', { name: 'Batal' }).click()
  await expect(page.getByRole('heading', { name: 'Data Contoh pekan baca' })).toBeVisible()
  await page.getByRole('button', { name: 'Hapus Data Contoh pekan baca' }).click()
  await page.getByRole('dialog', { name: 'Hapus agenda ini?' }).getByRole('button', { name: 'Ya, hapus' }).click()
  await expect(page.getByText('Belum ada agenda pada Februari 2027.')).toBeVisible()
  await page.getByRole('button', { name: 'Bulan ini' }).click()
  await expect(page.getByRole('heading', { name: 'Data Contoh rapat wali' })).toBeVisible()
})

for (const role of ['principal', 'teacher', 'student', 'parent']) {
  test(`kalender hanya dibaca oleh ${role}`, async ({ page }) => {
    await boot(page, role)
    await page.goto('/kalender')
    await expect(page.getByRole('heading', { name: 'Data Contoh rapat wali' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('button', { name: /Tambah|Ubah|Hapus/ })).toHaveCount(0)
    await page.getByRole('button', { name: 'Bulan sebelumnya' }).click()
    await expect(page.getByRole('heading', { name: 'Desember 2026' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Data Contoh libur semester' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Data Contoh rapat wali' })).toHaveCount(0)
  })
}

test('KKM berubah setelah dikonfirmasi dan isian tidak sah ditolak', async ({ page }) => {
  const writes = await boot(page, 'administrator')
  await page.goto('/pengaturan-sekolah')
  await expect(page.getByText('KKM saat ini 75')).toBeVisible()
  await page.getByLabel('KKM baru').fill('101')
  await page.getByRole('button', { name: 'Simpan KKM' }).click()
  await expect(page.getByRole('alert')).toContainText('Isi angka 0 sampai 100')
  await page.getByLabel('KKM baru').fill('72,5')
  await page.getByRole('button', { name: 'Simpan KKM' }).click()
  const dialog = page.getByRole('dialog', { name: 'Ubah KKM?' })
  await expect(dialog).toContainText('dari 75 menjadi 72,5')
  await expect(dialog).toContainText('termasuk nilai lama')
  expect(writes).toEqual([])
  await dialog.getByRole('button', { name: 'Ya, ubah KKM' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'KKM tersimpan: 72,5.' })).toBeVisible()
  await expect(page.getByText('KKM saat ini 72,5')).toBeVisible()
  expect(writes).toEqual([{ method: 'PATCH', path: 'grading_settings', body: { kkm: 72.5 } }])
})

test('administrator mengelola status absensi, jenis dokumen, dan masa simpan', async ({ page }) => {
  const writes = await boot(page, 'administrator')
  await page.goto('/pengaturan-sekolah')
  const tabs = page.getByRole('navigation', { name: 'Jenis pengaturan' })
  await tabs.getByRole('link', { name: 'Status absensi guru' }).click()
  await page.getByRole('button', { name: 'Tambah status absensi' }).click()
  await page.getByLabel('Nama', { exact: true }).fill('Dinas luar')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dinas luar' })).toBeVisible()
  await page.getByRole('button', { name: 'Tambah status absensi' }).click()
  await page.getByLabel('Nama', { exact: true }).fill('dinas LUAR')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Nama itu sudah dipakai')
  await page.getByRole('button', { name: 'Batal' }).click()
  await page.getByRole('button', { name: 'Ubah Dinas luar' }).click()
  await page.getByLabel('Aktif', { exact: true }).uncheck()
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Dinas luar' })).toContainText('Nonaktif')

  await tabs.getByRole('link', { name: 'Jenis dokumen guru' }).click()
  await expect(page.getByText('Belum ada jenis dokumen.')).toBeVisible()
  await page.getByRole('button', { name: 'Tambah jenis dokumen' }).click()
  await page.getByLabel('Nama', { exact: true }).fill('Data Contoh Prota')
  await page.getByLabel('Kategori').selectOption('penilaian')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Data Contoh Prota' })).toContainText('Penilaian')

  await tabs.getByRole('link', { name: 'Masa simpan data' }).click()
  await expect(page.getByText('Tidak ada data yang terhapus otomatis')).toBeVisible()
  await page.getByRole('button', { name: 'Ubah masa simpan Absensi' }).click()
  await page.getByLabel('Lama simpan').fill('6')
  await page.getByLabel('Setelah masa simpan').selectOption('archive')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByText('6 tahun ajaran, lalu diarsipkan')).toBeVisible()
  expect(writes.at(-1)).toEqual({ method: 'PATCH', path: 'retention_policies', body: { retention_years: 6, retention_unit: 'academic_years', action: 'archive' } })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})

test('penolakan server mempertahankan isian', async ({ page }) => {
  await boot(page, 'administrator', tables(), true)
  await page.goto('/pengaturan-sekolah/jenis-dokumen')
  await page.getByRole('button', { name: 'Tambah jenis dokumen' }).click()
  await page.getByLabel('Nama', { exact: true }).fill('Data Contoh Promes')
  await page.getByRole('button', { name: 'Simpan', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('tidak dapat melakukan tindakan tersebut')
  await expect(page.getByLabel('Nama', { exact: true })).toHaveValue('Data Contoh Promes')
})

test('kepala sekolah membaca pengaturan tanpa tombol ubah', async ({ page }) => {
  await boot(page, 'principal')
  await page.goto('/pengaturan-sekolah')
  await expect(page.getByText('KKM saat ini 75')).toBeVisible()
  await expect(page.getByText('Perubahan dilakukan oleh administrator.')).toBeVisible()
  await expect(page.getByLabel('KKM baru')).toHaveCount(0)
  for (const [path, text] of [['status-absensi', 'Hadir'], ['masa-simpan', '5 tahun ajaran, lalu dihapus']]) {
    await page.goto(`/pengaturan-sekolah/${path}`)
    await expect(page.getByRole('main').getByText(text, { exact: true })).toBeVisible()
    await expect(page.getByRole('main').getByRole('button', { name: /Tambah|Ubah|Simpan/ })).toHaveCount(0)
  }
})

test('peran lain tidak membuka pengaturan dan datanya tidak diminta', async ({ page }) => {
  for (const role of ['teacher', 'student', 'parent']) {
    await boot(page, role)
    const requests: string[] = []
    page.on('request', request => requests.push(request.url()))
    await page.goto('/pengaturan-sekolah/masa-simpan')
    await expect(page.getByText('Halaman ini untuk administrator dan kepala sekolah.')).toBeVisible()
    expect(requests.some(url => url.includes('retention_policies'))).toBe(false)
  }
})
