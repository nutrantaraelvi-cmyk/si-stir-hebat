import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { cacheKueri } from '../src/lib/api/cache.ts'
import { ambilRujukan, kelasJadwal, kontakSekolah, lupakanRujukan, penugasanJadwal, penugasanMengajar } from '../src/lib/api/school-references.ts'

/** Pembangun kueri tiruan: semua penyaring berantai, `await` memberi jawaban tabel itu. */
function klien(jawaban) {
  const dibaca = []
  const client = {
    from: tabel => {
      dibaca.push(tabel)
      const hasil = jawaban[tabel]
      const kueri = new Proxy({}, {
        get: (_target, nama) => nama === 'then'
          ? (selesai, gagal) => Promise.resolve(typeof hasil === 'function' ? hasil() : hasil).then(selesai, gagal)
          : () => kueri,
      })
      return kueri
    },
  }
  return { client, dibaca }
}
const isi = (data, count = data.length) => ({ data, error: null, count })

beforeEach(() => cacheKueri.kosongkan())

test('penugasan dibaca sekali untuk materi, tugas, modul ajar, dan asesmen', async () => {
  const baris = { id: 'a1', school_classes: { name: 'Data Contoh Kelas 1' }, subjects: { name: 'Data Contoh Mapel' } }
  const { client, dibaca } = klien({ teacher_assignments: isi([baris], 1200) })
  const pertama = await penugasanMengajar(client, 'u1')
  assert.deepEqual(pertama, { items: [baris], truncated: true })
  assert.deepEqual(await penugasanMengajar(client, 'u1'), pertama)
  assert.deepEqual(dibaca, ['teacher_assignments'])
  await penugasanMengajar(client, 'u2')
  assert.equal(dibaca.length, 2, 'hasil RLS akun lain tidak boleh dipakai bersama')
})

test('daftar kosong tidak disimpan supaya penugasan baru langsung terlihat', async () => {
  let ada = false
  const { client } = klien({ teacher_assignments: () => isi(ada ? [{ id: 'a1' }] : []) })
  assert.equal((await penugasanMengajar(client, 'u1')).items.length, 0)
  ada = true
  assert.equal((await penugasanMengajar(client, 'u1')).items.length, 1)
})

test('galat rujukan diteruskan dan dicoba lagi pada permintaan berikutnya', async () => {
  let putus = true
  const { client } = klien({ school_classes: () => putus ? { data: null, error: { code: '42501' }, count: null } : isi([{ id: 'k1' }]) })
  await assert.rejects(kelasJadwal(client, 'u1'), { code: '42501' })
  putus = false
  assert.equal((await kelasJadwal(client, 'u1')).items.length, 1)
})

test('lupakanRujukan membuang semua rujukan tetapi bukan peran', async () => {
  const { client, dibaca } = klien({ school_classes: isi([{ id: 'k1' }]), teacher_assignments: isi([{ id: 'a1' }]) })
  await cacheKueri.ambil('peran:u1', async () => 'administrator', { ttlMs: 60_000 })
  await Promise.all([kelasJadwal(client, 'u1'), penugasanJadwal(client, 'u1')])
  lupakanRujukan()
  await Promise.all([kelasJadwal(client, 'u1'), penugasanJadwal(client, 'u1')])
  assert.equal(dibaca.length, 4)
  assert.equal(await cacheKueri.ambil('peran:u1', async () => 'dibaca ulang', { ttlMs: 60_000 }), 'administrator')
})

test('kontak sekolah: data kosong boleh, galat tetap dilempar', async () => {
  const kontak = { name: 'Data Contoh Sekolah', whatsapp_number: '620000000000' }
  assert.deepEqual(await kontakSekolah(klien({ school_settings: { data: kontak, error: null } }).client, 'u1'), kontak)
  assert.equal(await kontakSekolah(klien({ school_settings: { data: null, error: null } }).client, 'u2'), null)
  await assert.rejects(kontakSekolah(klien({ school_settings: { data: null, error: { code: '42501' } } }).client, 'u3'), { code: '42501' })
})

test('ambilRujukan: pembatalan satu halaman tidak menggagalkan halaman lain', async () => {
  const batal = new AbortController()
  let lepas
  const muatan = new Promise(resolve => { lepas = resolve })
  const adaIsi = () => true
  const a = ambilRujukan('uji', 'u1', () => muatan, { adaIsi, signal: batal.signal })
  const b = ambilRujukan('uji', 'u1', () => muatan, { adaIsi })
  batal.abort()
  await assert.rejects(a, { name: 'AbortError' })
  lepas('isi')
  assert.equal(await b, 'isi')
})
