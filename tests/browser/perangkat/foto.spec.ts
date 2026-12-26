import { expect, test, type Page } from '@playwright/test'
import { ID_PENGGUNA, masukSebagai } from '../support/perangkat'

type Contoh = { lebar: number; tinggi: number; tipe?: string; nama?: string; exif?: boolean; polos?: boolean }

/** Pembuat foto tiruan di dalam halaman. Derau membuat ukurannya mendekati foto kamera; exif berisi putaran 90 derajat dan penanda lokasi. */
async function siapkanFoto(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, {
      async buatFoto({ lebar, tinggi, tipe = 'image/jpeg', nama = 'IMG_0001.jpg', exif = false, polos = false }: Contoh) {
        const ubin = Object.assign(document.createElement('canvas'), { width: 256, height: 256 })
        const kuas = ubin.getContext('2d')!
        const derau = kuas.createImageData(256, 256)
        for (let i = 0; i < derau.data.length; i += 1) derau.data[i] = i % 4 === 3 ? 255 : polos ? 200 : Math.random() * 255
        kuas.putImageData(derau, 0, 0)
        const kanvas = Object.assign(document.createElement('canvas'), { width: lebar, height: tinggi })
        const gambar = kanvas.getContext('2d')!
        gambar.fillStyle = gambar.createPattern(ubin, 'repeat')!
        gambar.fillRect(0, 0, lebar, tinggi)
        const isi = new Uint8Array(await (await new Promise<Blob>(selesai => { kanvas.toBlob(blob => selesai(blob!), tipe, .95) })).arrayBuffer())
        if (!exif) return new File([isi], nama, { type: tipe })
        const lokasi = [...'LOKASI-CONTOH'].map(huruf => huruf.charCodeAt(0))
        const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0, ...lokasi]
        const segmen = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]
        return new File([isi.subarray(0, 2), new Uint8Array([0xff, 0xe1, 0, segmen.length + 2, ...segmen]), isi.subarray(2)], nama, { type: tipe })
      },
    })
  })
}

async function kecilkan(page: Page, contoh: Contoh) {
  return page.evaluate(async contoh => {
    const { buatFoto, compressPhoto } = window as unknown as { buatFoto: (c: Contoh) => Promise<File>; compressPhoto: (f: File) => Promise<File | null> }
    const asli = await buatFoto(contoh)
    const hasil = (await compressPhoto(asli))!
    const gambar = new Image()
    gambar.src = URL.createObjectURL(hasil)
    await gambar.decode()
    return {
      asal: asli.size, ukuran: hasil.size, tipe: hasil.type, nama: hasil.name, sama: hasil === asli, lebar: gambar.naturalWidth, tinggi: gambar.naturalHeight,
      lokasi: new TextDecoder('latin1').decode(await hasil.arrayBuffer()).includes('LOKASI-CONTOH'),
    }
  }, contoh)
}

test.describe('pengecil foto', () => {
  test.beforeEach(async ({ page }) => {
    await siapkanFoto(page)
    await page.goto('/login')
    await page.addScriptTag({ type: 'module', content: "import { compressPhoto } from '/src/lib/compress-photo.ts'; window.compressPhoto = compressPhoto" })
    await page.waitForFunction(() => 'compressPhoto' in window)
  })

  test('foto kamera menyusut, tidak terbalik, dan lokasinya hilang', async ({ page }) => {
    const hasil = await kecilkan(page, { lebar: 4000, tinggi: 3000, exif: true })
    expect(hasil.tipe).toBe('image/jpeg')
    expect(hasil.nama).toBe('IMG_0001.jpg')
    expect(hasil.ukuran).toBeLessThan(hasil.asal / 2)
    // Kamera menyimpan foto tegak sebagai lanskap + tanda putar 90 derajat.
    expect([hasil.lebar, hasil.tinggi]).toEqual([1536, 2048])
    expect(hasil.lokasi).toBe(false)
  })

  test('foto kecil tidak diperbesar, tetapi lokasinya tetap dibuang', async ({ page }) => {
    const hasil = await kecilkan(page, { lebar: 640, tinggi: 480, exif: true })
    expect([hasil.lebar, hasil.tinggi]).toEqual([480, 640])
    expect(hasil.lokasi).toBe(false)
  })

  test('tangkapan layar PNG besar menjadi JPEG, PNG kecil dibiarkan', async ({ page }) => {
    const besar = await kecilkan(page, { lebar: 1290, tinggi: 2796, tipe: 'image/png', nama: 'Layar 1.png' })
    expect(besar).toMatchObject({ tipe: 'image/jpeg', nama: 'Layar 1.jpg', tinggi: 2048 })
    expect(besar.ukuran).toBeLessThan(besar.asal)
    expect(await kecilkan(page, { lebar: 400, tinggi: 300, tipe: 'image/png', nama: 'ikon.png', polos: true })).toMatchObject({ sama: true })
  })

  test('berkas lain dibiarkan, foto yang tidak bisa diolah ditolak', async ({ page }) => {
    const hasil = await page.evaluate(async () => {
      const { compressPhoto } = window as unknown as { compressPhoto: (f: File) => Promise<File | null> }
      const berkas = [new File(['%PDF-1.4'], 'surat.pdf', { type: 'application/pdf' }), new File(['bukan gambar'], 'rusak.jpg', { type: 'image/jpeg' })]
      return Promise.all(berkas.map(async satu => { const olahan = await compressPhoto(satu); return olahan === satu ? 'sama' : olahan }))
    })
    // Foto asli bisa memuat lokasi rumah, jadi tidak pernah dikirim sebagai gantinya.
    expect(hasil).toEqual(['sama', null])
  })
})

test('orang tua bisa mengirim foto kamera yang melebihi batas ukuran', async ({ page }) => {
  let tersimpan = ''
  const laporan = { id: 'laporan-satu', request_id: 'r', student_id: 'murid-satu', parent_profile_id: ID_PENGGUNA, report_date: '2026-11-19', reason: 'Data Contoh sakit', absence_kind: 'sick', status: 'submitted', teacher_id: null, teacher_note: '', revision: 0, created_at: '2026-11-19T01:00:00Z', updated_at: '2026-11-19T01:00:00Z' }
  await siapkanFoto(page)
  await page.addInitScript(() => {
    const asli = window.fetch
    Object.assign(window, { unggahan: [] })
    window.fetch = (masukan, opsi) => {
      if (opsi?.body instanceof FormData) (window as unknown as { unggahan: unknown[] }).unggahan.push(...[...opsi.body.values()].filter(isi => isi instanceof Blob).map(isi => ({ ukuran: (isi as Blob).size, tipe: (isi as Blob).type })))
      return asli(masukan, opsi)
    }
  })
  await masukSebagai(page, 'parent', async (route, url) => {
    const jawab = async (data: unknown) => { await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) }); return true }
    if (url.pathname.endsWith('/rpc/habit_students')) return jawab([{ id: 'murid-satu', name: 'Data Contoh Anak' }])
    if (url.pathname.endsWith('/guardian_absence_reports')) return jawab([laporan])
    if (url.pathname.includes('/object/list/')) return jawab(tersimpan ? [{ name: tersimpan }] : [])
    if (url.pathname.includes('/object/absence-report-files/')) { tersimpan = url.pathname.split('/').at(-1)!; return jawab({ Key: tersimpan }) }
    return false
  })
  await page.goto('/laporan-ketidakhadiran')
  await page.getByRole('button', { name: 'Lampiran bukti' }).click()
  const asal = await page.getByLabel(/Tambah berkas/).evaluate(async (kolom: HTMLInputElement) => {
    const foto = await (window as unknown as { buatFoto: (c: Contoh) => Promise<File> }).buatFoto({ lebar: 4000, tinggi: 3000, nama: 'Surat dokter.jpg' })
    const pindah = new DataTransfer()
    pindah.items.add(foto)
    kolom.files = pindah.files
    return foto.size
  })
  expect(asal).toBeGreaterThan(5 * 1024 * 1024)
  await page.getByRole('button', { name: 'Unggah lampiran' }).click()
  await expect(page.getByText('Lampiran berhasil diunggah.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Unduh Surat_dokter.jpg' })).toBeVisible()
  const [unggahan] = await page.evaluate(() => (window as unknown as { unggahan: Array<{ ukuran: number; tipe: string }> }).unggahan)
  expect(unggahan.tipe).toBe('image/jpeg')
  expect(unggahan.ukuran).toBeLessThan(5 * 1024 * 1024)
})
