import test from 'node:test'
import assert from 'node:assert/strict'
import { VERSION_META, findNewVersion, readVersion } from '../src/features/device/version-check.ts'
import { APP_VERSION_META } from '../scripts/lib/build-version.ts'

const lama = 'a'.repeat(40)
const baru = 'b'.repeat(40)
const halaman = versi => `<!doctype html><html><head><meta name="${APP_VERSION_META}" content="${versi}"></head><body></body></html>`

test('penanda versi di aplikasi sama dengan yang dibakar saat build', () => {
  assert.equal(VERSION_META, APP_VERSION_META)
  assert.equal(readVersion(halaman(baru)), baru)
  assert.equal(readVersion('<html></html>'), null)
  assert.equal(readVersion(halaman('bukan-sha')), null)
})

test('rilis baru dikenali dari halaman yang tayang', async () => {
  assert.equal(await findNewVersion(lama, async () => halaman(baru)), baru)
  assert.equal(await findNewVersion(baru, async () => halaman(baru)), null)
})

// undefined berarti belum terperiksa, sehingga dicoba lagi lebih cepat; null berarti memang sama.
test('tidak ada pemberitahuan palsu saat versi tidak diketahui atau jaringan gagal', async () => {
  let dipanggil = 0
  assert.equal(await findNewVersion(null, async () => { dipanggil += 1; return halaman(baru) }), null)
  assert.equal(dipanggil, 0, 'tanpa versi sendiri tidak perlu bertanya ke server')
  assert.equal(await findNewVersion(lama, async () => { throw new TypeError('Failed to fetch') }), undefined)
  // Halaman masuk Wi-Fi atau halaman galat hosting tidak membawa penanda versi.
  assert.equal(await findNewVersion(lama, async () => '<html>Masuk ke Wi-Fi sekolah</html>'), undefined)
})
