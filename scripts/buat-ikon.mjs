// Membuat ikon PNG untuk layar utama dari public/favicon.svg. Jalankan `npm run ikon:buat`
// setiap kali favicon.svg atau warna merek berubah, lalu commit hasilnya.
// Huruf di favicon.svg sudah berupa garis, jadi hasilnya tidak bergantung pada font perangkat.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const publik = resolve(import.meta.dirname, '../public')
const svg = await readFile(resolve(publik, 'favicon.svg'), 'utf8')
// Android memotong ikon maskable sendiri dan iOS membulatkan sudutnya sendiri: latar harus penuh.
const penuh = svg.replace(/ rx="\d+"/, '')
if (penuh === svg) throw new Error('favicon.svg tidak lagi memakai sudut bulat (rx). Sesuaikan skrip ini.')

const IKON = [
  { berkas: 'icons/icon-192.png', ukuran: 192, sumber: svg },
  { berkas: 'icons/icon-512.png', ukuran: 512, sumber: svg },
  { berkas: 'icons/maskable-192.png', ukuran: 192, sumber: penuh },
  { berkas: 'icons/maskable-512.png', ukuran: 512, sumber: penuh },
  { berkas: 'apple-touch-icon.png', ukuran: 180, sumber: penuh },
]

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined) })
try {
  await mkdir(resolve(publik, 'icons'), { recursive: true })
  for (const { berkas, ukuran, sumber } of IKON) {
    const page = await browser.newPage({ viewport: { width: ukuran, height: ukuran } })
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${ukuran}px;height:${ukuran}px}</style>${sumber}`)
    const png = await page.screenshot({ omitBackground: true })
    await writeFile(resolve(publik, berkas), png)
    await page.close()
    process.stdout.write(`${berkas} ${ukuran}x${ukuran}, ${png.length} byte\n`)
  }
} finally {
  await browser.close()
}
