import { expect, test, type Page, type Route } from '@playwright/test'
import { ID_PENGGUNA, masukSebagai, type Peran } from './support/perangkat'

// Peran dan data rujukan sekolah dibaca sekali lalu dipakai semua halaman.
// Yang dijaga di sini: hematnya nyata, dan tidak ada data basi yang bertahan saat akun,
// persetujuan, atau data sekolah berubah.

const KELAS = { id: 'kelas-1', name: 'Data Contoh Kelas 1A', academic_year_id: 'tahun-1', is_active: true, academic_years: { name: 'Data Contoh 2026/2027' } }
const PENUGASAN = { id: 'tugas-1', teacher_id: 'guru-1', class_id: 'kelas-1', subject_id: 'mapel-1', school_classes: { name: KELAS.name }, subjects: { name: 'Data Contoh Mapel' }, teachers: { name: 'Data Contoh Guru' } }

const jawab = async (route: Route, data: unknown) => { await route.fulfill({ json: data }); return true }

/** Sekolah tiruan yang menghitung pembacaan per tabel dan bisa mengganti peran di tengah jalan. */
async function sekolah(page: Page, awal: Peran) {
  const keadaan = { peran: awal, penugasan: [PENUGASAN], dibaca: {} as Record<string, number> }
  await masukSebagai(page, awal, async (route, url) => {
    const tabel = url.pathname.split('/').at(-1) ?? ''
    if (route.request().method() === 'POST' && tabel === 'school_classes') return jawab(route, { id: 'kelas-baru' })
    if (route.request().method() !== 'GET') return false
    const kunci = tabel === 'profiles' ? `profiles.${url.searchParams.get('select')}` : tabel
    keadaan.dibaca = { ...keadaan.dibaca, [kunci]: (keadaan.dibaca[kunci] ?? 0) + 1 }
    if (tabel === 'profiles') return jawab(route, [{ id: ID_PENGGUNA, full_name: 'Pengguna Uji', role: keadaan.peran }])
    if (tabel === 'school_classes') return jawab(route, [KELAS])
    if (tabel === 'academic_years') return jawab(route, [{ id: 'tahun-1', name: 'Data Contoh 2026/2027', starts_on: '2026-07-01', ends_on: '2027-06-30' }])
    if (tabel === 'subjects') return jawab(route, [{ id: 'mapel-1', name: 'Data Contoh Mapel', is_active: true }])
    if (tabel === 'teachers') return jawab(route, [{ id: 'guru-1', name: 'Data Contoh Guru', is_active: true }])
    if (tabel === 'teacher_assignments') return jawab(route, keadaan.penugasan)
    if (tabel === 'attendance_sessions') {
      const awalBaris = Number(url.searchParams.get('offset'))
      const jumlah = awalBaris === 0 ? 21 : 1
      return jawab(route, Array.from({ length: jumlah }, (_, i) => ({ id: `sesi-${awalBaris + i}`, class_id: 'kelas-1', held_on: '2026-12-01' })))
    }
    return false
  })
  return keadaan
}

/** Pindah halaman lewat menu seperti pengguna: aplikasi tidak dimuat ulang, jadi isi memori bertahan. */
async function buka(page: Page, menu: string, judul: string) {
  await expect(page.locator('.main-nav a', { hasText: new RegExp(`^${menu}$`) })).toBeAttached()
  const utama = page.getByRole('navigation', { name: 'Navigasi utama' }).getByRole('link', { name: menu, exact: true })
  const cepat = page.getByRole('navigation', { name: 'Navigasi cepat' }).getByRole('link', { name: menu, exact: true })
  if (await utama.count()) await utama.click()
  else if (await cepat.count()) await cepat.click()
  else {
    await page.getByRole('button', { name: /^Lainnya/ }).click()
    await page.getByRole('navigation', { name: 'Menu tambahan' }).getByRole('link', { name: menu, exact: true }).click()
  }
  await expect(page.getByRole('heading', { level: 1, name: judul })).toBeVisible()
}

test('peran dan penugasan dibaca sekali untuk semua halaman guru', async ({ page }) => {
  const data = await sekolah(page, 'teacher')
  await page.goto('/materi')
  await expect(page.getByRole('heading', { level: 1, name: 'Materi Kelas' })).toBeVisible()
  for (const { menu, judul = menu, tombol } of [
    { menu: 'Materi Kelas', tombol: 'Buat materi' }, { menu: 'Tugas Kelas', tombol: 'Buat tugas' },
    { menu: 'Modul Ajar', tombol: 'Buat modul' }, { menu: 'Asesmen', judul: 'Asesmen dan Nilai', tombol: 'Buat asesmen' },
  ]) {
    await buka(page, menu, judul)
    await page.getByRole('button', { name: tombol }).click()
    await expect(page.getByLabel('Penugasan')).toContainText(`${KELAS.name} · Data Contoh Mapel`)
  }
  expect(data.dibaca['profiles.role']).toBe(1)
  expect(data.dibaca.teacher_assignments).toBe(1)
})

test('mengganti halaman sesi absensi tidak membaca ulang kelas dan penugasan', async ({ page }) => {
  const data = await sekolah(page, 'teacher')
  await page.goto('/absensi')
  const sesi = page.getByLabel('Sesi absensi', { exact: true })
  await expect(sesi).toHaveValue('sesi-0')
  await expect(page.getByLabel(/Kelas penugasan/)).toContainText(KELAS.name)
  const awal = { ...data.dibaca }
  await page.getByRole('navigation', { name: 'Halaman sesi absensi' }).getByRole('button', { name: 'Berikutnya' }).click()
  await expect(sesi).toHaveValue('sesi-20')
  await expect(page.getByLabel(/Kelas penugasan/)).toContainText(KELAS.name)
  expect(data.dibaca.attendance_sessions).toBe(awal.attendance_sessions + 1)
  for (const tabel of ['school_classes', 'academic_years', 'teacher_assignments', 'subjects', 'teachers', 'profiles.role']) {
    expect(data.dibaca[tabel], tabel).toBe(awal[tabel])
  }
})

test('akun yang baru disetujui mendapat menu dan halamannya tanpa memuat ulang aplikasi', async ({ page }) => {
  const data = await sekolah(page, 'pending')
  await page.goto('/akun')
  await expect(page.getByText('Menunggu penetapan peran').first()).toBeVisible()
  await expect(page.locator('.main-nav a', { hasText: /^Jurnal$/ })).toHaveCount(0)
  data.peran = 'teacher'
  await page.locator('.main-nav a:visible, .bottom-nav a:visible').filter({ hasText: /Dashboard|Dasbor/ }).first().click()
  await buka(page, 'Jurnal', 'Jurnal mengajar')
  await expect(page.getByRole('button', { name: 'Catat jurnal hari ini' })).toBeVisible()
})

test('penugasan yang baru dibuat langsung terlihat oleh guru yang belum punya', async ({ page }) => {
  const data = await sekolah(page, 'teacher')
  data.penugasan = []
  await page.goto('/jurnal')
  await expect(page.getByText('Belum ada penugasan aktif', { exact: false })).toBeVisible()
  data.penugasan = [PENUGASAN]
  await buka(page, 'Absensi', 'Absensi')
  await expect(page.getByLabel(/Kelas penugasan/)).toContainText(KELAS.name)
  await buka(page, 'Jurnal', 'Jurnal mengajar')
  await expect(page.getByRole('button', { name: 'Catat jurnal hari ini' })).toBeVisible()
  await expect(page.getByText('Belum ada penugasan aktif', { exact: false })).toHaveCount(0)
})

test('data sekolah yang baru disimpan admin langsung dipakai halaman lain', async ({ page }) => {
  const data = await sekolah(page, 'administrator')
  await page.goto('/jadwal')
  await expect(page.getByLabel('Kelas jadwal')).toContainText(KELAS.name)
  await buka(page, 'Pengumuman', 'Pengumuman')
  await buka(page, 'Jadwal', 'Jadwal Pelajaran')
  await expect(page.getByLabel('Kelas jadwal')).toContainText(KELAS.name)
  expect(data.dibaca.school_classes).toBe(1)

  await buka(page, 'Data sekolah', 'Data sekolah')
  await page.getByRole('link', { name: 'Kelas', exact: true }).click()
  await page.getByRole('button', { name: 'Tambah kelas' }).click()
  await page.getByLabel('Tahun ajaran').selectOption('tahun-1')
  await page.getByLabel('Nama kelas').fill('Data Contoh Kelas 1B')
  await page.getByLabel(/^Tingkat/).fill('1')
  await page.getByLabel('Kapasitas').fill('28')
  await page.getByRole('button', { name: 'Simpan data' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'berhasil disimpan' })).toBeVisible()
  // Jadwal sekali, daftar kelas saat dibuka, lalu sekali lagi setelah menyimpan.
  await expect.poll(() => data.dibaca.school_classes).toBe(3)
  await buka(page, 'Jadwal', 'Jadwal Pelajaran')
  await expect(page.getByLabel('Kelas jadwal')).toContainText(KELAS.name)
  expect(data.dibaca.school_classes).toBe(4)
})

test('tombol Muat ulang di jadwal membaca ulang data rujukan', async ({ page }) => {
  const data = await sekolah(page, 'teacher')
  await page.goto('/jadwal')
  await expect(page.getByLabel('Kelas jadwal')).toContainText(KELAS.name)
  await page.getByRole('button', { name: 'Muat ulang', exact: true }).click()
  await expect.poll(() => data.dibaca.school_classes).toBe(2)
})

test('keluar lalu masuk lagi tidak memakai peran dari sesi sebelumnya', async ({ page }) => {
  const data = await sekolah(page, 'teacher')
  await page.goto('/jurnal')
  await expect(page.getByRole('button', { name: 'Catat jurnal hari ini' })).toBeVisible()
  await buka(page, 'Akun', 'Pengguna Uji')
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  data.peran = 'principal'
  await page.getByLabel('Email', { exact: true }).fill('akun-uji@example.test')
  await page.getByLabel('Kata sandi', { exact: true }).fill('sandi contoh uji')
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.main-nav a', { hasText: /^Audit log$/ })).toBeAttached()
  await buka(page, 'Jurnal', 'Jurnal mengajar')
  await expect(page.getByText('Belum ada jurnal yang dapat Anda akses')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Catat jurnal hari ini' })).toHaveCount(0)
})
