import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { startServer } from '../../scripts/server/start.mjs'
import { masukSebagai } from '../browser/support/perangkat'
import { FOLDER_BUILD } from './build'

const VERSI_BARU = 'b'.repeat(40)
const kabarLuring = (page: Page) => page.getByRole('alert').filter({ hasText: 'sedang offline' })
const kabarVersi = (page: Page) => page.getByRole('status').filter({ hasText: 'Versi baru' })
const versiTayang = (page: Page) => page.locator('meta[name="app-version"]').getAttribute('content')

/** Tunggu service worker mengendalikan halaman, seperti pada kunjungan kedua dan seterusnya. */
const siapLuring = (page: Page) => page.evaluate(async () => {
  await navigator.serviceWorker.ready
  if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
})

/** Potongan halaman yang ada di daftar build tetapi belum tersimpan di perangkat. */
const belumTersimpan = (page: Page) => page.evaluate(async () => {
  const daftar: string[] = await (await fetch('/aset.json')).json()
  const ada = await Promise.all(daftar.map(jalur => caches.match(jalur)))
  return daftar.length ? ada.filter(aset => !aset).length : -1
})

/** Ketebalan Poppins yang benar-benar termuat; document.fonts.check() juga bernilai true untuk huruf yang tidak ada. */
const poppinsTermuat = (page: Page) => page.evaluate(() => [...document.fonts].filter(huruf => /Poppins/.test(huruf.family) && huruf.status === 'loaded').length)

test('aplikasi dan semua halamannya tetap terbuka saat koneksi dan server mati', async ({ page, context }) => {
  const server = await startServer({ folder: FOLDER_BUILD, port: 0, replicas: 2 })
  try {
    let putus = false
    await masukSebagai(page, 'teacher', async route => { if (putus) await route.abort('internetdisconnected'); return putus })
    await page.clock.install()
    await page.goto(`${server.url}/dashboard`)
    await expect(page.getByRole('navigation', { name: 'Navigasi cepat' }).getByRole('link', { name: 'Absensi', exact: true })).toBeVisible()
    await expect.poll(() => poppinsTermuat(page), { message: 'huruf dari domain sendiri harus termuat' }).toBeGreaterThan(0)
    await siapLuring(page)
    // Halaman lain disimpan 15 detik setelah aplikasi terbuka.
    await page.clock.fastForward(16_000)
    await expect.poll(() => belumTersimpan(page), { timeout: 30_000 }).toBe(0)

    putus = true
    await context.setOffline(true)
    await server.stop()
    await expect(kabarLuring(page)).toBeVisible()

    // Halaman yang belum pernah dibuka, tanpa memuat ulang.
    await page.getByRole('navigation', { name: 'Navigasi cepat' }).getByRole('link', { name: 'Absensi', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Absensi' })).toBeVisible()

    // Aplikasi ditutup lalu dibuka lagi, langsung ke halaman yang belum pernah dibuka.
    await page.goto(`${server.url}/jurnal`)
    await expect(kabarLuring(page)).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'Jurnal mengajar' })).toBeVisible()
    await page.goto(`${server.url}/dashboard`)
    await expect(kabarLuring(page)).toBeVisible()
    await expect(page.getByRole('alert').filter({ hasText: 'Profil belum dapat dimuat' })).toBeVisible()
  } finally { await server.stop() }
})

test('rilis baru ditawarkan lalu dipakai penuh setelah Muat ulang', async ({ page }) => {
  const folderBaru = await mkdtemp(join(tmpdir(), 'si-stir-rilis-'))
  let server = await startServer({ folder: FOLDER_BUILD, port: 0, replicas: 1 })
  const { url } = server
  try {
    await cp(FOLDER_BUILD, folderBaru, { recursive: true })
    const html = await readFile(join(folderBaru, 'index.html'), 'utf8')
    await writeFile(join(folderBaru, 'index.html'), html.replace(/(name="app-version" content=")[0-9a-f]{40}/, `$1${VERSI_BARU}`))

    await masukSebagai(page, 'teacher')
    await page.goto(`${url}/dashboard`)
    await siapLuring(page)
    const versiLama = await versiTayang(page)
    expect(versiLama).toMatch(/^[0-9a-f]{40}$/)

    await server.stop()
    server = await startServer({ folder: folderBaru, port: Number(new URL(url).port), replicas: 1 })
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect(kabarVersi(page)).toBeVisible()
    expect(await versiTayang(page), 'pekerjaan yang sedang dibuka tidak dimuat ulang sendiri').toBe(versiLama)
    await kabarVersi(page).getByRole('button', { name: 'Muat ulang' }).click()
    await expect.poll(() => versiTayang(page).catch(() => null)).toBe(VERSI_BARU)
    await expect(kabarVersi(page)).toHaveCount(0)
  } finally {
    await server.stop()
    await rm(folderBaru, { recursive: true, force: true })
  }
})
