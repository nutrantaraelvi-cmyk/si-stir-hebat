# Arsitektur API SI STIR HEBAT

Status: usulan desain, 23 Des 2026. Melengkapi [ARSITEKTUR_APLIKASI.md](ARSITEKTUR_APLIKASI.md) dan [API_CONTRACT.md](API_CONTRACT.md). Butir bertanda **Keputusan** perlu persetujuan pemilik sebelum dicatat di [DECISIONS.md](DECISIONS.md).

## 1. Konteks

SI STIR HEBAT tidak memiliki server API sendiri. "API" adalah tiga permukaan Supabase yang dipanggil dari SPA dengan publishable key dan sesi Auth:

| Permukaan | Dipakai untuk | Otoritas |
| --- | --- | --- |
| PostgREST (`from(...)`) | baca/tulis satu tabel atau view sederhana | RLS + grant |
| RPC (`rpc(...)`) | transaksi, agregasi, idempotensi, audit, validasi lintas tabel | `security definer` + pemeriksaan `auth.uid()` |
| Storage | berkas privat (dokumen, materi, tugas) | Storage policy per path |

Desain ini tidak mengubah prinsip itu. Yang diatur adalah cara klien memanggil permukaan tersebut supaya kode terstruktur, hemat jaringan, dan antarmuka terasa cepat.

### Kondisi saat ini (diukur 23 Des 2026)

- 144 panggilan `from`/`rpc` tersebar di 44 file; 35 di antaranya file halaman `.tsx`. Hanya 9 modul `api` domain (komunikasi, dokumen sekolah, notifikasi, kebiasaan siswa, data-changes, audit, akun, 2FA, presensi guru, laporan izin).
- Tidak ada lapisan cache: setiap kunjungan ulang halaman memuat ulang data dari awal. 70 `useEffect` mengelola fetch sendiri-sendiri.
- Pola yang sudah baik dan dipertahankan: kolom eksplisit (tidak ada `select('*')`), halaman 25 baris dengan sentinel `hasMore`, ID dari klien untuk mutasi yang dapat diulang, `abortSignal` (65 tempat), RPC agregat `dashboard_overview`, antrean offline presensi, parsing XLSX di Web Worker.
- 18 query memakai `count: 'exact'`, yang memaksa PostgreSQL menghitung seluruh baris pada setiap permintaan.

## 2. Lapisan

```mermaid
flowchart TB
  P["Halaman / komponen (.tsx)<br/>hanya render + event"] --> H["Hook domain<br/>features/&lt;domain&gt;/use-*.ts"]
  H --> Q["Cache query<br/>src/lib/api/query.ts"]
  H --> A["Modul API domain<br/>features/&lt;domain&gt;/api/*.ts"]
  A --> C["Inti API bersama<br/>src/lib/api/*"]
  C --> S["Klien Supabase<br/>src/lib/supabase.ts"]
  S --> PG[("PostgREST / RPC / Storage<br/>RLS = otoritas")]
```

| Lapisan | Tanggung jawab | Dilarang |
| --- | --- | --- |
| Halaman `.tsx` | render, status memuat/kosong/gagal, event pengguna | memanggil `supabase.from/rpc/storage` langsung |
| Hook `use-*.ts` | menggabungkan query + mutasi, kunci cache, invalidasi | logika SQL/kolom |
| Modul API domain | satu fungsi per operasi, kolom, urutan, validasi input, parsing respons ke tipe | state React, teks UI selain pesan validasi |
| Inti `src/lib/api/` | paginasi, normalisasi error, retry, validasi bentuk, cache | pengetahuan domain |

Aturan dependensi: panah hanya ke bawah. Modul API domain menerima `SupabaseClient` sebagai parameter (seperti sekarang) agar dapat diuji dengan klien tiruan dan PGlite.

## 3. Struktur folder

```
src/lib/api/
  errors.ts        ApiError + pemetaan kode PostgREST/Postgres ke pesan Indonesia
  page.ts          Page<T>, ambilHalaman() offset, ambilHalamanKeyset()
  parse.ts         helper validasi bentuk respons (record, string, count, oneOf)
  retry.ts         retry hanya untuk operasi idempoten, backoff + jitter
  query.ts         cache query: kunci, staleTime, dedupe, invalidasi
  index.ts         ekspor publik

src/features/<domain>/
  api/
    index.ts       ekspor publik domain
    <entitas>.ts   fungsi baca/tulis per entitas
    types.ts       tipe baris + input
  use-<entitas>.ts hook query/mutasi
  <Halaman>.tsx
```

Satu file per entitas, 200-400 baris. Nama fungsi tetap berbahasa Indonesia sesuai pola yang ada (`daftar*`, `cari*`, `buat*`, `ubah*`, `kirim*`, `hapus*`).

## 4. Kontrak inti

### 4.1 Halaman

```ts
// src/lib/api/page.ts
export const PAGE_SIZE = 25
export type Page<T> = { readonly items: readonly T[]; readonly hasMore: boolean }
export type KeysetPage<T> = Page<T> & { readonly nextCursor: string | null }

export function validasiHalaman(page: number): number  // 0..10000, lempar ApiError 'invalid_input'
export function potongSentinel<T>(rows: readonly T[]): Page<T>  // ambil PAGE_SIZE + 1, laporkan hasMore
```

- **Offset** (`range`) tetap untuk daftar kecil dan halaman admin.
- **Keyset** (`created_at,id < cursor`) untuk daftar yang terus tumbuh: pesan, notifikasi, audit, presensi, jurnal. Biaya konstan berapa pun nomor halamannya dan stabil saat ada baris baru.
- Sentinel `hasMore` menggantikan `count: 'exact'`. Jika angka total memang perlu ditampilkan, ambil dari RPC agregat atau pakai `count: 'estimated'` dengan label "sekitar".

### 4.2 Error

```ts
// src/lib/api/errors.ts
export type ApiErrorCode =
  | 'invalid_input' | 'invalid_response' | 'unauthenticated' | 'forbidden' | 'not_found'
  | 'conflict' | 'rate_limited' | 'network' | 'timeout' | 'server' | 'aborted' | 'unknown'

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly retryable: boolean
  readonly cause?: unknown
}

export function normalisasiError(error: unknown): ApiError
```

Pemetaan minimum:

| Sumber | Kode |
| --- | --- |
| `42501` (termasuk pelanggaran RLS), HTTP 403 | `forbidden` |
| `PGRST301`-`PGRST303` (JWT tidak valid/kedaluwarsa), HTTP 401 | `unauthenticated` (memicu refresh sesi / ke login) |
| `PGRST116` pada `single()` | `not_found` |
| `23505` unique, `40001` revisi tidak cocok dari RPC | `conflict` |
| `23514`, `23502`, `23503`, `22P02`, `22001`, `22023`, `55000`, `P0001` | `invalid_input` |
| `57014` statement timeout, HTTP 408/504 | `timeout` (retryable) |
| HTTP 429 | `rate_limited` |
| `TypeError: Failed to fetch`, offline | `network` (retryable) |
| `AbortError` (dilempar atau dikembalikan supabase-js) | `aborted`; tidak ditampilkan, diabaikan oleh hook |
| bentuk respons tidak sesuai | `invalid_response` |
| selain itu | `unknown` |
| HTTP 5xx | `server` (retryable) |

Pesan untuk pengguna dibuat dari `code`, bukan dari teks mentah Postgres, supaya nama tabel, kolom, atau isi constraint tidak bocor ke UI. Detail asli disimpan di `cause` untuk log pengembangan saja.

### 4.3 Validasi bentuk respons

Modul API memvalidasi respons RPC yang mengembalikan `json` (pola `record()`/`count()` di [dashboard-overview.ts](../src/lib/dashboard-overview.ts)). Helper itu dipindah ke `src/lib/api/parse.ts` agar dipakai ulang. Untuk `from(...)` dengan kolom eksplisit, tipe hasil `supabase gen types` cukup; validasi runtime tidak diwajibkan.

**K1 (default sementara, belum diputuskan pemilik):** helper kecil buatan sendiri di `parse.ts`, belum `zod`. Alasan: helper sendiri (tanpa dependensi baru, bundle tetap kecil); tinjau ulang bila skema respons RPC bertambah banyak.

### 4.4 Retry dan idempotensi

- Baca: retry otomatis maksimal 2 kali untuk `network`/`server`, backoff 300 ms lalu 900 ms dengan jitter.
- Tulis: retry otomatis hanya bila operasi idempoten, yaitu memakai ID dari klien (`kirimPesan`) atau `expectedRevision` (dokumen). Sebelum mengulang, periksa apakah tulisan pertama sudah masuk (`cariPesan(id)`).
- Mutasi lain tidak diulang otomatis; pengguna melihat tombol "Coba lagi".

## 5. Cache dan responsivitas

### 5.1 Cache query

**K2 (disetujui pemilik 23 Des 2026):** `@tanstack/react-query`.

Rekomendasi: **TanStack Query**. Kebutuhan proyek ini (dedupe permintaan, stale-while-revalidate, invalidasi setelah mutasi, refetch saat tab aktif kembali, pembatalan saat unmount, mutasi optimistis) adalah fungsi intinya, sudah teruji luas, dan menggantikan sebagian besar dari 70 `useEffect` fetch manual. Biayanya satu dependensi (~13 kB gzip). Jika pemilik menolak dependensi baru, `query.ts` sendiri cukup untuk dedupe + TTL + invalidasi prefix, tanpa refetch-on-focus dan devtools.

Konvensi kunci (berlaku untuk dua opsi):

```ts
['komunikasi', 'pesan', { page }]
['dokumen-sekolah', 'daftar', { status, page }]
['dokumen-sekolah', 'detail', id]
['profil', 'saya']
```

Segmen pertama = domain, kedua = jenis data. Mutasi meng-invalidasi berdasarkan prefiks (`['dokumen-sekolah']`). Kunci tidak boleh memuat data pribadi selain ID.

`staleTime` per jenis data:

| Data | staleTime | Alasan |
| --- | --- | --- |
| Master (kelas, mapel, kategori dokumen, tahun ajaran) | 30 menit | jarang berubah |
| Profil sendiri, peran | 5 menit + invalidasi saat login/logout | dipakai di banyak halaman |
| Daftar kerja (dokumen, jurnal, tugas) | 30 detik | dibuka bolak-balik |
| Pesan, notifikasi belum dibaca | 0 + refetch saat tab aktif | harus segar |
| Ringkasan dashboard | 60 detik | agregat mahal |

Saat logout, seluruh cache dibersihkan agar data satu akun tidak tampil untuk akun berikutnya di perangkat bersama (ponsel keluarga, komputer sekolah).

### 5.2 Responsivitas UI

1. **Tampilkan data cache dulu**, perbarui di belakang; indikator kecil "memperbarui" alih-alih layar memuat penuh.
2. **Skeleton** seukuran konten untuk muatan pertama, bukan spinner penuh halaman.
3. **Mutasi optimistis** untuk aksi kecil yang mudah dibatalkan (tandai notifikasi dibaca, centang kebiasaan, kirim pesan dengan status "mengirim"). Rollback bila gagal. Aksi berdampak (persetujuan dokumen, nilai, presensi final) menunggu konfirmasi server.
4. **Prefetch** data rute saat tautan menu di-hover/fokus dan bersamaan dengan `lazy()` chunk halaman, sehingga kode dan data dimuat paralel.
5. **Debounce 300 ms** untuk kotak pencarian; batalkan permintaan sebelumnya.
6. **Pembatalan**: setiap query meneruskan `signal` ke `.abortSignal()`; hasil yang tiba setelah unmount dibuang.
7. **Offline**: antrean offline hanya untuk presensi (sudah ada). Domain lain menampilkan status "tidak ada koneksi" dan tombol coba lagi; tidak menyimpan tulisan tertunda.
8. **Kerja berat di Worker**: XLSX sudah; PDF rapor besar dan impor CSV mengikuti pola yang sama.

## 6. Efisiensi query dan database

| Aturan | Penerapan |
| --- | --- |
| Satu layar, satu permintaan bila bisa | Dashboard per peran dan halaman detail yang butuh 3+ tabel memakai RPC agregat (pola `dashboard_overview`). Permintaan yang tetap terpisah dijalankan paralel dengan `Promise.all`. |
| Tanpa N+1 | Relasi dimuat lewat embed PostgREST (`kelas(nama)`) atau RPC, bukan perulangan per baris. |
| Kolom eksplisit | Konstanta `columns` per entitas; jangan mengambil `body`/isi panjang di daftar. |
| Hitung dengan hemat | Ganti 18 `count: 'exact'` dengan sentinel, RPC agregat, atau `estimated`. |
| Indeks mengikuti urutan | Setiap `order(...)` + filter RLS utama punya indeks komposit, misal `(student_id, created_at desc, id desc)`. Diperiksa dengan `EXPLAIN` di PGlite/staging dan Supabase Performance Advisor. |
| Fungsi RLS murah | Helper peran di policy dibungkus `(select auth.uid())` dan fungsi `stable` agar tidak dievaluasi per baris. |
| Batas ukuran | Daftar maks 25 baris; ekspor besar memakai RPC/stream bertahap dengan label cakupan. |
| Storage | Signed URL berumur pendek dibuat saat diminta, bukan untuk semua baris daftar. |

## 7. Keamanan (tidak berubah, ditegaskan)

- RLS, grant minimum, dan pemeriksaan di RPC tetap satu-satunya otorisasi. Hook dan cache tidak pernah memutuskan akses.
- Semua nilai dari pengguna dikirim sebagai parameter PostgREST/RPC, tidak pernah disusun ke string filter (`or(...)` dengan teks mentah dilarang; pakai RPC berparameter).
- Hanya `VITE_SUPABASE_URL` dan publishable key di klien.
- Pesan error ke pengguna berasal dari `ApiError.code`.
- Rate limiting untuk operasi sensitif (login, pencarian akun, 2FA) tetap di sisi Supabase/RPC.

## 8. Contoh lengkap satu domain

```ts
// src/features/komunikasi/api/pesan.ts
import type { SupabaseClient } from '@supabase/supabase-js'
import { PAGE_SIZE, potongSentinel, validasiHalaman, normalisasiError, type Page } from '../../../lib/api'
import type { PesanKomunikasi } from './types'

const columns = 'id,assignment_id,student_id,parent_profile_id,body,author_id,created_at'

export async function daftarPesan(client: SupabaseClient, page: number, signal?: AbortSignal): Promise<Page<PesanKomunikasi>> {
  const p = validasiHalaman(page)
  const query = client.from('communication_messages').select(columns)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE)
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw normalisasiError(error)
  return potongSentinel(data as PesanKomunikasi[])
}
```

```ts
// src/features/komunikasi/use-pesan.ts
export const kunciPesan = {
  semua: ['komunikasi', 'pesan'] as const,
  halaman: (page: number) => ['komunikasi', 'pesan', { page }] as const,
}

export function usePesan(page: number) {
  return useQuery({
    queryKey: kunciPesan.halaman(page),
    queryFn: ({ signal }) => daftarPesan(requireClient(), page, signal),
    staleTime: 0,
  })
}
```

```tsx
// src/features/komunikasi/Communication.tsx
const { data, error, isPending, isFetching } = usePesan(page)
// render saja; tidak ada supabase di file ini
```

## 9. Rencana migrasi bertahap

Setiap tahap adalah PR kecil terpisah, dengan tes ditulis lebih dulu dan `npm run check` + suite browser hijau.

| Tahap | Isi | Tes |
| --- | --- | --- |
| 0 | K2 disetujui 23 Des 2026; K1 memakai default helper sendiri | - |
| 1 | `src/lib/api/` (errors, page, parse, retry) + tes unit; belum dipakai halaman | unit: pemetaan setiap kode error, batas halaman, sentinel, retry hanya idempoten |
| 2 | Provider cache + `requireClient()` + bersihkan cache saat logout | unit + browser: logout lalu login akun lain tidak melihat data lama |
| 3 | Pindahkan domain yang sudah punya `api/` ke pola hook (komunikasi, notifikasi, dokumen sekolah, kebiasaan siswa) | tes yang ada tetap hijau |
| 4 | Ekstrak `api/` untuk domain yang masih fetch di `.tsx`, mulai dari yang paling banyak panggilan: presensi (18), asesmen/rapor (11), materi/modul ajar/tugas (15), jadwal (8), jurnal (8), supervisi (7) | unit per fungsi API + PGlite untuk RLS |
| 5 | Ganti `count: 'exact'`; keyset untuk pesan, notifikasi, audit, presensi, jurnal; indeks pendukung lewat migration baru | PGlite + `EXPLAIN` |
| 6 | RPC agregat untuk dashboard guru, wali, siswa (meniru `dashboard_overview`) | PGlite: cakupan data per peran |
| 7 | Lint guard: ESLint `no-restricted-syntax` melarang `.from(`/`.rpc(` di `src/**/*.tsx` | CI |

Tahap 5-6 menyentuh database: migration hosted hanya diterapkan setelah CI `db` hijau dan persetujuan pemilik, sesuai [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md).

## 10. Ukuran keberhasilan

| Indikator | Target | Cara ukur |
| --- | --- | --- |
| Panggilan Supabase di `.tsx` | 0 | lint guard tahap 7 |
| Kunjungan ulang halaman dalam staleTime | 0 permintaan jaringan | tab Network / tes browser |
| Permintaan saat membuka dashboard | 1-2 | tes browser menghitung request |
| Muatan pertama daftar di ponsel 4G | data tampil < 1,5 s | Playwright dengan throttling |
| `count: 'exact'` | 0 tanpa alasan tertulis | grep di CI |
| Cakupan tes `src/lib/api` | >= 90% | coverage unit |
