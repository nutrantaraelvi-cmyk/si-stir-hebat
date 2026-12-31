import { expect, test, type Page } from '@playwright/test'

const userId = '10000000-0000-4000-8000-000000000051'
const user = {
  id: userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: 'guru@example.test',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
}
const session = {
  access_token: `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'browser-test-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user,
}

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' })

type Attendance = {
  id: string
  teacher_profile_id: string
  attendance_on: string
  check_in_at: string | null
  check_out_at: string | null
  check_in_request_id: string
  check_out_request_id: string | null
  revision: number
  created_at: string
  updated_at: string
}

type Correction = {
  id: string
  request_id: string
  attendance_id: string | null
  attendance_on: string
  requester_profile_id: string
  proposed_check_in_at: string | null
  proposed_check_out_at: string | null
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  reviewed_by: string | null
  reviewed_at: string | null
  review_note: string
  revision: number
  created_at: string
  teacher_attendance?: Pick<Attendance, 'check_in_at' | 'check_out_at'> | null
}

function makeAttendance(overrides: Partial<Attendance> = {}): Attendance {
  return {
    id: 'attendance-one',
    teacher_profile_id: userId,
    attendance_on: today,
    check_in_at: null,
    check_out_at: null,
    check_in_request_id: 'stored-request',
    check_out_request_id: null,
    revision: 0,
    created_at: `${today}T00:00:00.000Z`,
    updated_at: `${today}T00:00:00.000Z`,
    ...overrides,
  }
}

function makeCorrection(overrides: Partial<Correction> = {}): Correction {
  return {
    id: 'correction-one',
    request_id: 'correction-request',
    attendance_id: 'attendance-one',
    attendance_on: '2026-11-19',
    requester_profile_id: 'teacher-profile',
    proposed_check_in_at: '2026-11-19T00:15:00.000Z',
    proposed_check_out_at: null,
    reason: 'Data Contoh lupa mencatat jam masuk',
    status: 'pending',
    reviewed_by: null,
    reviewed_at: null,
    review_note: '',
    revision: 0,
    created_at: '2026-11-19T02:00:00.000Z',
    ...overrides,
  }
}

async function installSession(page: Page) {
  await page.addInitScript(({ storedSession }) => {
    localStorage.setItem('sb-school-abc-auth-token', JSON.stringify(storedSession))
  }, { storedSession: session })
  await page.route('https://fonts.googleapis.com/**', route => route.abort())
  await page.route('https://fonts.gstatic.com/**', route => route.abort())
}

async function mockSupabase(page: Page, role: string, initial: Attendance[], corrections: Correction[], options: { alreadyCheckedIn?: boolean; unlinked?: boolean; loseFirstCorrection?: boolean } = {}) {
  const rows = [...initial]
  const reviewIds: string[] = []
  const proposals: Record<string, unknown>[] = []
  const tableReads: string[] = []
  let checks = 0

  await installSession(page)
  await page.route('https://school-abc.supabase.co/**', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (data: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })

    if (url.pathname.endsWith('/user')) return json({ user })
    if (url.pathname.endsWith('/profiles')) return json([{ role }])
    if (url.pathname.endsWith('/teacher_attendance')) {
      if (request.method() === 'GET') tableReads.push(url.pathname)
      const start = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 26)
      const bounds = url.searchParams.getAll('attendance_on').map(value => ({ from: value.startsWith('gte.'), day: value.slice(4) }))
      const inRange = rows.filter(row => bounds.every(({ from, day }) => from ? row.attendance_on >= day : row.attendance_on <= day))
      return json(inRange.slice(start, start + limit))
    }
    if (url.pathname.endsWith('/teachers')) {
      const requested = url.searchParams.get('profile_id') ?? ''
      return json([{ profile_id: 'teacher-profile', name: 'Data Contoh Guru Satu' }, { profile_id: userId, name: 'Data Contoh Guru Dua' }].filter(row => requested.includes(row.profile_id)))
    }
    if (url.pathname.endsWith('/teacher_attendance_corrections')) {
      if (request.method() === 'GET') tableReads.push(url.pathname)
      const start = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 26)
      return json(corrections.slice(start, start + limit))
    }

    if (url.pathname.endsWith('/rpc/record_teacher_attendance')) {
      checks += 1
      if (options.unlinked) return json({ code: '42501', message: 'Active teacher profile required' }, 403)
      if (options.alreadyCheckedIn) {
        rows.unshift(makeAttendance({ check_in_at: `${today}T00:10:00+08:00` }))
        return json({ code: '23505', message: 'duplicate key value violates unique constraint' }, 409)
      }
      if (checks === 1) return route.abort()
      const payload = request.postDataJSON()
      const saved = makeAttendance({ check_in_at: `${today}T00:00:00.000Z`, check_in_request_id: payload.requested_id })
      rows.unshift(saved)
      return json(saved)
    }

    if (url.pathname.endsWith('/rpc/request_teacher_attendance_correction')) {
      const payload = request.postDataJSON()
      proposals.push(payload)
      // Seperti RPC asli: ID permintaan yang sama mengembalikan koreksi pertama.
      const stored = corrections.find(item => item.request_id === payload.requested_id)
      const saved = stored ?? makeCorrection({
        request_id: payload.requested_id, reason: payload.requested_reason, attendance_on: payload.requested_day,
        proposed_check_in_at: payload.proposed_check_in, proposed_check_out_at: payload.proposed_check_out,
      })
      if (!stored) corrections.unshift(saved)
      if (options.loseFirstCorrection && proposals.length === 1) return route.abort()
      return json(saved)
    }

    if (url.pathname.endsWith('/rpc/review_teacher_attendance_correction')) {
      const payload = request.postDataJSON()
      reviewIds.push(payload.target_id)
      // Seperti RPC asli, balasan tidak memuat relasi teacher_attendance.
      const { teacher_attendance: attendance, ...current } = corrections[0]
      const updated = { ...current, status: payload.decision as Correction['status'], revision: current.revision + 1, review_note: payload.note }
      corrections[0] = { ...updated, teacher_attendance: attendance }
      for (const other of corrections.slice(1)) {
        if (payload.decision === 'approved' && other.teacher_attendance) other.teacher_attendance = { ...other.teacher_attendance, check_in_at: updated.proposed_check_in_at }
      }
      return json(updated)
    }

    // Jumlah belum dibaca di navigasi; tidak diuji di spec ini.

    if (url.pathname.endsWith('/rpc/count_unread_notifications')) return route.fulfill({ status: 200, contentType: 'application/json', body: '0' })

    throw new Error(`Permintaan Supabase tidak dikenal: ${request.method()} ${url.pathname}`)
  })

  return { checks: () => checks, proposals, reviewIds, tableReads }
}

test('teacher attendance retries check-in with the same request id', async ({ page }) => {
  const state = await mockSupabase(page, 'teacher', [], [])

  await page.goto('/absensi-guru')
  await expect(page.getByRole('heading', { name: 'Absensi guru', level: 1 })).toBeVisible()
  await expect(page.getByText('Belum ada absensi guru pada rentang tanggal ini.')).toBeVisible()

  await page.getByRole('button', { name: 'Absen masuk' }).click()
  await expect(page.getByText('Absen masuk belum terkonfirmasi. ID permintaan dipertahankan; coba lagi dengan tombol yang sama.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim ulang absen masuk' })).toBeVisible()

  await page.getByRole('button', { name: 'Kirim ulang absen masuk' }).click()
  await expect(page.getByText('Absen masuk tercatat.')).toBeVisible()
  await expect(page.getByRole('article').getByText(/^Masuk /)).toBeVisible()
  expect(state.checks()).toBe(2)
  await expect(page.getByRole('button', { name: 'Absen masuk' })).toBeVisible()
})

test('principal reviews a teacher correction', async ({ page }) => {
  const state = await mockSupabase(page, 'principal', [makeAttendance({ check_in_at: `${today}T00:00:00.000Z` })], [makeCorrection({
    teacher_attendance: { check_in_at: '2026-11-19T01:30:00.000Z', check_out_at: null },
  })])

  await page.goto('/absensi-guru')
  const correction = page.getByRole('region', { name: 'Koreksi masuk' }).getByRole('article')
  await expect(correction.getByRole('heading', { name: 'Data Contoh Guru Satu' })).toBeVisible()
  await expect(correction).toContainText('19 November 2026')
  await expect(correction).toContainText('Tercatat masuk 09.30, keluar —.')
  await expect(correction).toContainText('Usulan masuk 08.15, keluar tetap.')
  await expect(page.getByRole('region', { name: 'Riwayat absensi' }).getByRole('heading', { name: 'Data Contoh Guru Dua' })).toBeVisible()
  await expect(page.getByText('Data Contoh lupa mencatat jam masuk')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Absen masuk' })).toHaveCount(0)

  await page.getByLabel('Catatan keputusan untuk koreksi ini').fill('Data Contoh disetujui setelah pemeriksaan')
  await page.getByRole('button', { name: 'Setujui koreksi' }).click()
  await expect(page.getByText('Koreksi absensi disetujui.')).toBeVisible()
  await expect(page.getByRole('article').getByText('Disetujui', { exact: true })).toBeVisible()
  await expect(correction).toContainText('19 November 2026')
  expect(state.reviewIds).toEqual(['correction-one'])
})

test('kepala sekolah wajib menulis alasan sebelum menolak koreksi', async ({ page }) => {
  const state = await mockSupabase(page, 'principal', [], [makeCorrection()])
  await page.goto('/absensi-guru')
  const note = page.getByLabel('Catatan keputusan untuk koreksi ini')
  await expect(note).toHaveAccessibleDescription('Wajib diisi minimal 5 karakter bila koreksi ditolak.')
  await note.fill('  1234  ')
  await page.getByRole('button', { name: 'Tolak koreksi' }).click()
  await expect(page.getByRole('alert')).toContainText('Alasan penolakan wajib diisi minimal 5 karakter.')
  await expect(note).toBeFocused()
  expect(state.reviewIds).toEqual([])

  await note.fill('Data Contoh jam tidak sesuai')
  await page.getByRole('button', { name: 'Tolak koreksi' }).click()
  await expect(page.getByText('Koreksi absensi ditolak; absensi tidak berubah.')).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(state.reviewIds).toEqual(['correction-one'])
})

for (const role of ['parent', 'student', 'pending'] as const) {
  test(`${role} cannot open teacher attendance`, async ({ page }) => {
    const state = await mockSupabase(page, role, [], [])

    await page.goto('/absensi-guru')
    await expect(page.getByText('Halaman ini tersedia untuk guru, kepala sekolah, dan administrator.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Absen masuk' })).toHaveCount(0)
    expect(state.tableReads).toEqual([])
  })
}

test('teacher pages through attendance history and clears the truncation notice on the last page', async ({ page }) => {
  const rows = Array.from({ length: 26 }, (_, index) => makeAttendance({
    id: `attendance-${index + 1}`,
    attendance_on: `2026-10-${String(26 - index).padStart(2, '0')}`,
    revision: index,
  }))
  await mockSupabase(page, 'teacher', rows, [])

  await page.goto('/absensi-guru')
  await page.getByLabel('Dari').fill('2026-10-01')
  await page.getByRole('button', { name: 'Terapkan rentang' }).click()
  const pager = page.getByRole('navigation', { name: 'Halaman riwayat absensi guru' })
  const truncation = page.getByText('Daftar terpotong; muat halaman berikutnya.')

  await expect(page.getByText(/^Revisi 0\./)).toBeVisible()
  await expect(page.getByText(/^Revisi 25\./)).toHaveCount(0)
  await expect(truncation).toBeVisible()
  await expect(pager.getByText('Halaman 1', { exact: true })).toBeVisible()

  await pager.getByRole('button', { name: 'Berikutnya' }).click()
  await expect(page.getByText(/^Revisi 25\./)).toBeVisible()
  await expect(page.getByText(/^Revisi 0\./)).toHaveCount(0)
  await expect(pager.getByText('Halaman 2', { exact: true })).toBeVisible()
  await expect(truncation).toHaveCount(0)

  await pager.getByRole('button', { name: 'Sebelumnya' }).click()
  await expect(page.getByText(/^Revisi 0\./)).toBeVisible()
  await expect(pager.getByText('Halaman 1', { exact: true })).toBeVisible()
  await expect(truncation).toBeVisible()
})

test('guru yang lupa absen keluar mengusulkan jam keluar saja', async ({ page }) => {
  const day = '2026-11-19'
  const state = await mockSupabase(page, 'teacher', [makeAttendance({ attendance_on: day, check_in_at: `${day}T00:10:00.000Z` })], [])

  await page.goto('/absensi-guru')
  await page.getByLabel('Dari').fill('2026-11-01')
  await page.getByRole('button', { name: 'Terapkan rentang' }).click()
  await page.getByLabel('Tanggal absensi').fill(day)
  await expect(page.getByText('Tercatat masuk 08.10, keluar —. Kosongkan jam yang tidak perlu diubah.')).toBeVisible()
  await page.getByLabel('Usulan jam keluar').fill('15:00')
  await page.getByLabel('Alasan koreksi').fill('Data Contoh lupa absen keluar setelah rapat')
  await page.getByRole('button', { name: /koreksi$/ }).click()

  await expect(page.getByText('Koreksi absensi diajukan dan menunggu persetujuan kepala sekolah.')).toBeVisible()
  expect(state.proposals).toEqual([expect.objectContaining({
    requested_day: day, proposed_check_in: null, proposed_check_out: `${day}T07:00:00.000Z`,
  })])
})

test('guru yang lupa absen masuk mengajukan koreksi untuk hari tanpa catatan', async ({ page }) => {
  const state = await mockSupabase(page, 'teacher', [], [])

  await page.goto('/absensi-guru')
  await page.getByLabel('Tanggal absensi').fill(today)
  await expect(page.getByText('Bila lupa absen masuk pada tanggal itu, isi jam masuknya.')).toBeVisible()
  await page.getByLabel('Usulan jam masuk').fill('07:10')
  await page.getByLabel('Alasan koreksi').fill('Data Contoh sinyal hilang')
  await page.getByRole('button', { name: /koreksi$/ }).click()

  await expect(page.getByText('Koreksi absensi diajukan dan menunggu persetujuan kepala sekolah.')).toBeVisible()
  expect(state.proposals).toEqual([expect.objectContaining({ requested_day: today, proposed_check_out: null })])
})

test('kepala sekolah melihat bahwa koreksi akan membuat catatan baru', async ({ page }) => {
  await mockSupabase(page, 'principal', [], [makeCorrection({ attendance_id: null, teacher_attendance: null })])

  await page.goto('/absensi-guru')
  const correction = page.getByRole('region', { name: 'Koreksi masuk' }).getByRole('article')
  await expect(correction).toContainText('19 November 2026')
  await expect(correction).toContainText('Menyetujui koreksi ini membuat catatannya.')
  await expect(correction).toContainText('Usulan masuk 08.15, keluar kosong.')
})

test('absensi hari ini tetap tampil saat riwayat disaring ke tanggal lain', async ({ page }) => {
  await mockSupabase(page, 'teacher', [makeAttendance({ check_in_at: `${today}T00:10:00+08:00` })], [])

  await page.goto('/absensi-guru')
  const summary = page.getByRole('region', { name: 'Absensi hari ini' })
  await expect(summary).toContainText('masuk 00.10')
  await page.getByLabel('Dari').fill('2026-10-01')
  await page.getByLabel('Sampai').fill('2026-10-31')
  await page.getByRole('button', { name: 'Terapkan rentang' }).click()
  await expect(page.getByText('Belum ada absensi guru pada rentang tanggal ini.')).toBeVisible()
  await expect(summary).toContainText('masuk 00.10')
})

test('absen yang sudah tercatat tidak menyuruh guru mengulang', async ({ page }) => {
  await mockSupabase(page, 'teacher', [], [], { alreadyCheckedIn: true })

  await page.goto('/absensi-guru')
  await page.getByRole('button', { name: 'Absen masuk' }).click()
  await expect(page.getByRole('alert')).toHaveText('Absen masuk hari ini sudah tercatat.')
  await expect(page.getByRole('button', { name: 'Absen masuk', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Kirim ulang absen masuk' })).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Absensi hari ini' })).toContainText('masuk 00.10')
})

test('akun yang belum terhubung ke data guru diarahkan ke administrator', async ({ page }) => {
  await mockSupabase(page, 'teacher', [], [], { unlinked: true })

  await page.goto('/absensi-guru')
  await page.getByRole('button', { name: 'Absen masuk' }).click()
  await expect(page.getByRole('alert')).toContainText('Hubungi administrator sekolah')
  await expect(page.getByRole('button', { name: 'Kirim ulang absen masuk' })).toHaveCount(0)
})

test('menerapkan rentang yang sama memuat ulang, bukan berhenti di layar memuat', async ({ page }) => {
  await mockSupabase(page, 'teacher', [], [])

  await page.goto('/absensi-guru')
  await page.getByRole('button', { name: 'Terapkan rentang' }).click()
  await expect(page.getByText('Belum ada absensi guru pada rentang tanggal ini.')).toBeVisible()
})

test('isian yang diubah setelah jawaban hilang tidak dilaporkan tersimpan', async ({ page }) => {
  await mockSupabase(page, 'teacher', [makeAttendance({ check_in_at: `${today}T07:10:00+08:00` })], [], { loseFirstCorrection: true })

  await page.goto('/absensi-guru')
  await page.getByLabel('Tanggal absensi').fill(today)
  await page.getByLabel('Usulan jam keluar').fill('15:00')
  await page.getByLabel('Alasan koreksi').fill('Data Contoh lupa absen keluar')
  await page.getByRole('button', { name: /koreksi$/ }).click()
  await expect(page.getByRole('alert')).toContainText('Koreksi belum terkonfirmasi')

  await page.getByLabel('Usulan jam keluar').fill('16:00')
  await page.getByRole('button', { name: 'Kirim ulang koreksi' }).click()
  await expect(page.getByRole('alert')).toContainText('perubahan isian terakhir tidak ikut tercatat')
  await expect(page.getByText('Koreksi absensi diajukan dan menunggu')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Koreksi saya' })).toContainText('keluar 15.00')
})

test('menyetujui satu koreksi memperbarui jam tercatat pada koreksi lain di hari yang sama', async ({ page }) => {
  const recorded = { check_in_at: '2026-11-19T01:30:00.000Z', check_out_at: null }
  await mockSupabase(page, 'principal', [], [
    makeCorrection({ teacher_attendance: recorded }),
    makeCorrection({ id: 'correction-two', proposed_check_in_at: null, proposed_check_out_at: '2026-11-19T07:00:00.000Z', teacher_attendance: recorded }),
  ])

  await page.goto('/absensi-guru')
  const second = page.getByRole('region', { name: 'Koreksi masuk' }).getByRole('article').nth(1)
  await expect(second).toContainText('Tercatat masuk 09.30')
  await page.getByRole('button', { name: 'Setujui koreksi' }).first().click()
  await expect(second).toContainText('Tercatat masuk 08.15')
})
