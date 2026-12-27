# Arsitektur infrastruktur dan deployment SI STIR HEBAT

Status: desain, 23 Desember 2026. Disusun dari kode, workflow, konfigurasi hosting, dan dokumen di repo.

Dokumen ini menjawab tiga pertanyaan: **bagaimana aplikasi berjalan di produksi, bagaimana ia menahan beban, dan bagaimana pembaruan sampai ke pengguna tanpa merusak apa pun.** Prinsipnya satu kalimat: rancang infrastruktur agar perubahan aman, penskalaan bisa diperkirakan, dan pemulihan cepat.

Yang tidak diulang di sini:

- Rincian pipeline, environment, dan secret: [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md) dan [CI_RUNBOOK.md](CI_RUNBOOK.md).
- Cache, DNS, batas Auth, dan kapasitas: [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md).
- Backup, restore, staging, dan penerapan migration hosted: [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md).
- Permukaan server (Auth, PostgREST, RPC, Storage): [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md).
- Estimasi beban dan ketersediaan: [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Ringkasan per topik

| Topik | Di SI STIR HEBAT | Status |
| --- | --- | --- |
| VM, container, serverless | Tanpa server sendiri. Frontend statis di CDN, backend terkelola (Supabase). Container hanya dipakai di CI | **Ada** |
| Orkestrasi container | Tidak diperlukan. "Orkestrasi" yang ada adalah urutan langkah rilis di `release.yml` | **Ada** |
| Jaringan cloud dan subnet privat | Tidak ada VPC. Batas keamanan ada di RLS, kunci publishable, dan header CSP | **Ada**, satu **Usulan** |
| Autoscaling horizontal dan vertikal | CDN otomatis. Database diskalakan vertikal secara manual | **Ada** |
| Multi-AZ dan multi-region | CDN multi-region. Database satu region, dilindungi backup | **Keputusan** |
| Infrastructure as Code | Skema, hosting, header, dan pipeline ada di repo. Pengaturan dashboard belum | **Ada**, satu **Celah** |
| Dasar CI/CD | `ci.yml`, `security.yml`, `release.yml`, `drift.yml`, `smoke.yml` | **Ada**, satu **Celah** besar di Cloudflare |
| Rolling, blue-green, canary | Blue-green di Vercel. Canary sengaja tidak dipakai | **Ada**, **Keputusan** |
| Health probe dan graceful shutdown | Smoke per jam dan sesudah rilis. Klien menangani chunk lama dan antrean offline | **Ada**, satu **Usulan** |
| Migration database kompatibel ke belakang | Aturan expand-contract dan pemeriksa migration | **Ada**, satu **Usulan** |
| Strategi rollback | Frontend otomatis di Vercel. Database maju atau restore | **Ada**, satu **Celah** di Cloudflare |

## 2. Topologi produksi

```mermaid
flowchart LR
  Dev["Kode di GitHub<br/>origin/main"] --> CI["ci.yml + security.yml<br/>gerbang verify"]
  CI --> Rel["release.yml<br/>reviewer pemilik"]
  Rel -->|"1. db push"| DB[("Supabase rsvoodhdxyrrprqogwop<br/>Postgres + Auth + Storage<br/>satu region")]
  Rel -->|"2. deploy tanpa domain, smoke, promote"| V["Vercel CDN<br/>aktif"]
  Dev -.->|"Workers Builds, langsung saat push"| CF["Cloudflare Workers<br/>transisi D15"]
  U["Browser guru, murid, wali<br/>service worker"] --> V
  U -.-> CF
  U -->|"HTTPS, JWT, RLS"| DB
  S["smoke.yml per jam<br/>drift.yml harian"] --> V
  S --> DB
```

Panah putus-putus menandai jalur transisi D15 yang belum melewati gerbang rilis (lihat 6.2).

Alur pembaruan seperti pada slide sumber, dipetakan ke project ini:

```
Kode sumber ──► CI (verify) ──► Build statis per environment ──► Deployment (CDN) + migration (Supabase)
                                 (bukan image container)
```

## 3. Compute: VM, container, atau serverless (**Ada**)

| Pilihan | Cocok bila | Di sini |
| --- | --- | --- |
| VM | Butuh kendali OS penuh, proses jangka panjang | Tidak. Satu sekolah tidak butuh server yang harus dipatch dan dipantau |
| Container | Banyak layanan backend dengan dependensi berbeda | Hanya di CI: job `db` menjalankan `supabase start` (Docker) untuk menguji migration di Postgres asli |
| Serverless / terkelola | Beban kecil sampai sedang, tim kecil, tanpa operator | **Dipilih.** SPA statis di CDN, data di Supabase, logika server di RPC dan trigger PostgreSQL |

Konsekuensinya, banyak topik slide (orkestrasi, subnet privat, probe Kubernetes, graceful shutdown proses) tidak berlaku secara harfiah. Padanannya dijelaskan per bagian di bawah. Pemicu untuk meninjau ulang: ada integrasi yang butuh kode server dengan secret (misalnya webhook WhatsApp). Jawabannya tetap serverless, yaitu Supabase Edge Function (B2 di [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md)), bukan VM.

## 4. Jaringan

**Ada:**

- Semua lalu lintas HTTPS. HSTS dua tahun dan `upgrade-insecure-requests` di `vercel.json`, dijaga `tests/security-headers.test.mjs`. Di branch `ai/claude-cloudflare`, `public/_headers` memuat header yang sama dan tes yang sama memastikan keduanya tidak berbeda.
- CSP membatasi koneksi keluar ke `self`, `*.supabase.co`, dan Turnstile. Huruf dilayani dari domain sendiri.
- Peramban hanya memegang kunci publishable: `guard-env.mjs` menghentikan build bila `VITE_SUPABASE_PUBLISHABLE_KEY` bukan kunci publishable yang valid.

**Kenapa tidak ada subnet privat:** Data API Supabase memang dirancang publik dan diamankan RLS per baris. Memindahkannya ke jaringan privat berarti butuh server perantara, dan itu menambah komponen yang bisa down tanpa menambah keamanan berarti untuk beban ini.

**Usulan I1:** periksa pengaturan jaringan database di Supabase Dashboard (Database → Settings): wajibkan SSL untuk koneksi langsung, dan bila paket mendukung pembatasan jaringan, batasi koneksi Postgres langsung (port 5432/6543) ke IP yang benar-benar perlu. Data API (HTTPS) tidak terpengaruh, jadi aplikasi tetap jalan. Catatan: runner GitHub Actions memakai IP yang berubah-ubah, jadi `release.yml` dan `drift.yml` yang memakai `db push`/`db diff` akan terhalang. Putuskan dulu apakah langkah database tetap dari CI atau dipindah ke laptop pemilik sebelum membatasi.

## 5. Penskalaan dan ketersediaan

### 5.1 Autoscaling (**Ada**)

| Lapisan | Horizontal | Vertikal | Pemicu tindakan |
| --- | --- | --- | --- |
| CDN (Vercel/Cloudflare) | Otomatis, edge global | Tidak relevan | Tidak ada. Berkas statis tidak habis |
| Supabase PostgREST + Auth | Dikelola Supabase | Ikut compute project | Galat 429 Auth saat satu kelas login bersamaan: naikkan batas laju, bukan compute |
| PostgreSQL | Read replica (belum perlu) | Naikkan compute di dashboard, manual | CPU > 70% terus-menerus atau koneksi mendekati batas di Reports → Database |

Angka dan langkah pemeriksaan ada di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md). Autoscaling database otomatis tidak diperlukan: beban sekolah punya pola yang bisa diperkirakan (puncak pagi saat presensi, akhir semester saat rapor), jadi penskalaan manual menjelang akhir semester sudah cukup.

### 5.2 Multi-AZ dan multi-region (**Keputusan**)

- Frontend sudah multi-region karena dilayani CDN.
- Database satu region. Multi-region untuk satu sekolah tidak sebanding dengan biaya dan kerumitannya.
- Yang menggantikannya adalah **target pemulihan yang jelas:**

| Kejadian | Target pulih (RTO) | Data yang boleh hilang (RPO) | Cara |
| --- | --- | --- | --- |
| Rilis frontend rusak | < 5 menit | 0 | Rollback deployment (bagian 8) |
| Migration rusak | < 1 jam | 0 | Migration perbaikan maju |
| Database rusak atau terhapus | < 1 hari kerja | Sejak backup terakhir | Restore sesuai [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 8 |
| Region Supabase down | Menunggu Supabase | 0 | Tidak ada tindakan; aplikasi tetap terbuka (service worker), presensi masuk antrean offline |

Paket Free tidak punya PITR atau backup harian, jadi RPO baris ketiga sepenuhnya bergantung pada `db dump` manual. **Keputusan I2 (pemilik):** naik ke paket Pro (backup harian) atau tetapkan jadwal dump manual mingguan dan menjelang akhir semester.

## 6. Infrastructure as Code dan CI/CD

### 6.1 Apa yang sudah menjadi kode (**Ada**)

| Infrastruktur | Berkas | Cara sampai ke hosted |
| --- | --- | --- |
| Skema, RLS, trigger, RPC | `supabase/migrations/*.sql` | `release.yml` (`db push`) dengan persetujuan |
| Konfigurasi Auth lokal | `supabase/config.toml` | `supabase config push` manual. Jangan push utuh: site URL dan redirect di file adalah nilai lokal |
| Hosting Vercel | `vercel.json` | Ikut deploy |
| Hosting Cloudflare | `wrangler.jsonc`, `worker/index.js`, `public/_headers` | Workers Builds (branch `ai/claude-cloudflare`, belum di-merge ke `main`) |
| Pipeline | `.github/workflows/*.yml`, diperiksa `check-ci.mjs` | Ikut push |
| Pengaman build | `scripts/guard-env.mjs`, `check-demo-bundle.mjs`, `check-migrations.mjs` | Ikut CI |

**Celah I3: pengaturan yang hanya ada di dashboard.** Batas laju Auth, SMTP, URL redirect Auth produksi, build variables Workers Builds, environment variables Vercel, GitHub Environments dan reviewer, serta branch protection tidak tercatat di repo. Bila diubah lewat dashboard, tidak ada jejak dan tidak bisa dipulihkan dari repo.

**Usulan:** jangan langsung pakai Terraform. Untuk satu project dan satu pemilik, biaya belajarnya tidak sebanding. Buat dulu inventaris di `docs/` berisi nama pengaturan, nilai yang diharapkan (tanpa secret), dan cara memeriksanya, lalu periksa ulang setiap rilis. Tinjau ulang Terraform bila ada project staging terpisah yang harus dibuat identik dengan produksi.

### 6.2 CI/CD

Pipeline Vercel sudah lengkap sesuai [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md): satu SHA lulus CI, migration lebih dulu, deploy tanpa domain, smoke, promote, smoke domain, rollback otomatis.

**Celah I4 (paling penting): jalur Cloudflare melewati gerbang rilis.** Workers Builds secara bawaan membuat versi baru dan langsung mengirim 100% trafik ke versi itu pada setiap push ke branch produksinya. Begitu domain dialihkan ke Cloudflare, push ke `main` langsung sampai ke pengguna tanpa urutan migration-dulu, tanpa smoke kandidat, dan tanpa persetujuan pemilik. Itu mundur dari yang sudah dicapai di Vercel.

**Usulan perbaikan, sebelum domain dialihkan:**

1. Ubah deploy command Workers Builds menjadi `npx wrangler versions upload`. Push hanya membuat versi baru, belum menerima trafik.
2. Di `release.yml`, ganti langkah Vercel dengan padanan Workers:

| Langkah Vercel sekarang | Padanan Cloudflare Workers |
| --- | --- |
| `vercel deploy --prebuilt --prod --skip-domain` | `wrangler versions upload` (dari SHA yang disetujui) |
| Smoke pada URL deployment | Smoke pada URL pratinjau versi (aktifkan preview URLs) |
| `vercel promote` | `wrangler versions deploy <version-id>@100%` |
| `vercel rollback` | `wrangler rollback <version-id-sebelumnya>` |

3. Secret Cloudflare (`CLOUDFLARE_API_TOKEN` dengan izin Workers saja, `CLOUDFLARE_ACCOUNT_ID`) disimpan di environment `production`, bukan di level repo, sesuai aturan `check-ci.mjs`.
4. Hapus langkah Vercel dari `release.yml` hanya setelah Vercel dilepas (D15).

## 7. Strategi deployment

### 7.1 Pilihan (**Keputusan**)

| Strategi | Cara kerja | Dipakai? | Alasan |
| --- | --- | --- | --- |
| Rolling | Server diganti bertahap satu per satu | Tidak relevan | Tidak ada armada server |
| Blue-green | Versi baru disiapkan penuh, lalu trafik dipindah sekaligus | **Ya** | Vercel: deploy `--skip-domain` lalu `promote`. Cloudflare: `versions upload` lalu `versions deploy` |
| Canary | Sebagian kecil trafik ke versi baru, dinaikkan bertahap | **Tidak** | Lihat 7.2 |

### 7.2 Kenapa tidak canary

Cloudflare Workers mendukung gradual deployment (pembagian trafik per persen). Tetap tidak dipakai karena:

1. **Sampel terlalu kecil.** Pengguna satu sekolah hanya ratusan orang. 10% trafik selama satu jam tidak menghasilkan sinyal galat yang bisa dibedakan dari derau.
2. **Version skew pada aset ber-hash.** Saat dua versi berbagi trafik, HTML dari versi A bisa meminta `/assets/index-<hashA>.js` yang dilayani versi B, lalu 404. Mencegahnya butuh version affinity (header `Cloudflare-Workers-Version-Key` lewat Transform Rule), satu lapisan lagi yang harus dirawat.
3. **Basis data satu.** Canary hanya membagi frontend. Kedua versi tetap memakai skema yang sama, jadi risiko terbesar (migration) tidak terlindungi canary. Yang melindunginya adalah expand-contract (bagian 9).

Pemicu untuk meninjau ulang: aplikasi dipakai lebih dari satu sekolah.

## 8. Rollback

| Lapisan | Cara | Otomatis? | Status |
| --- | --- | --- | --- |
| Frontend Vercel | `vercel rollback` ke deployment sebelumnya bila smoke domain gagal | Ya, di `release.yml` | **Ada** |
| Frontend Cloudflare | `wrangler rollback`. Batas: 100 versi terakhir | Belum | **Celah**, ikut perbaikan I4 |
| Skema database | Tidak pernah rollback otomatis. Perbaiki dengan migration maju | Tidak, disengaja | **Ada** |
| Data | Restore dump ke project baru, verifikasi, alihkan env | Tidak | **Ada**, runbook bagian 8 |
| Klien yang sudah memuat versi rusak | Service worker mengambil cangkang baru di latar belakang; muat ulang otomatis bila chunk hilang | Ya | **Ada** |

Syarat agar rollback frontend selalu aman: frontend versi lama harus tetap bekerja dengan skema versi baru. Itulah fungsi aturan di bagian 9. Catatan Cloudflare: rollback tidak mengubah resource yang terhubung, dan halaman yang dimuat sebelum rollback bisa meminta aset versi lebih baru. Worker sudah menjawab 404 `no-store` untuk `/assets/*` yang hilang, dan `register-sw.ts` memuat ulang sekali, jadi pengguna mendapat cangkang yang benar.

## 9. Pembaruan sampai ke pengguna

### 9.1 Health probe (padanan) (**Ada**)

Tanpa proses jangka panjang, tidak ada liveness/readiness probe. Padanannya:

| Probe | Pelaksana | Frekuensi |
| --- | --- | --- |
| Kandidat rilis sehat | `smoke-production.mjs` pada URL deployment sebelum promote | Setiap rilis |
| Produksi sehat | `smoke.yml`; gagal dua kali berturut-turut membuka issue | Tiap 10 menit pada jam sekolah, per jam di luar itu. **Belum berjalan** sampai branch default diubah ke `main` |
| Skema hosted sesuai repo | `drift.yml` | Harian |

**I5: penanda versi (selesai).** `vite.config.ts` menanam `<meta name="app-version">` dan `smoke-production.mjs` membandingkannya dengan `SMOKE_EXPECTED_SHA`. Alasan awalnya: smoke tidak bisa membuktikan bahwa yang tayang adalah SHA yang baru dirilis. Tanamkan SHA commit saat build (misalnya `<meta name="app-version">` dari variabel build), lalu smoke membandingkannya dengan SHA rilis. Ini juga membantu laporan galat dari guru: versi yang mereka pakai terlihat.

### 9.2 Graceful shutdown (padanan di sisi klien) (**Ada**)

Yang "dimatikan" saat rilis bukan server, tetapi versi aplikasi yang sedang terbuka di peramban. Penanganannya:

- **Service worker** (`public/sw.js`) memakai stale-while-revalidate untuk navigasi: cangkang lama tampil seketika, cangkang baru diambil di latar belakang, dan dipakai pada kunjungan berikutnya. Cache lama dibersihkan saat versi SW berganti. Cangkang disimpan dari `/`, bukan `/index.html`: Cloudflare mengalihkan `/index.html` (307), dan peramban menolak respons hasil pengalihan untuk navigasi. Respons semacam itu tidak pernah disimpan.
- **Semua halaman tersimpan:** 15 detik setelah pengguna masuk, service worker mengunduh potongan JS/CSS yang tercantum di `/aset.json` (dibuat saat build; sekitar 0,3 MB terkompresi per rilis). Langkah ini dilewati bila perangkat memakai mode hemat data atau jaringan 2G.
- **Versi baru:** aplikasi yang sedang terbuka membandingkan `<meta name="app-version">` miliknya dengan yang tayang, pertama 10 detik setelah dibuka lalu setiap 60 sampai 75 menit. Bila berbeda, muncul "Versi baru sudah tersedia" dengan tombol **Muat ulang** dan **Nanti**. Aplikasi tidak pernah memuat ulang sendiri karena versi baru, supaya isian yang belum disimpan tidak hilang.
- **Chunk hilang:** `register-sw.ts` menangkap `vite:preloadError` dan memuat ulang sekali (dibatasi 10 detik agar tidak berulang).
- **Mutasi yang sedang berjalan:** semua mutasi membawa `request_id`, jadi aman diulang bila jaringan putus di tengah rilis. Presensi yang diisi saat offline tersimpan di antrean (`offline-queue.ts`) dan dikirim saat tersambung.

### 9.3 Migration kompatibel ke belakang (**Ada**)

Aturan expand → deploy → contract sudah berlaku ([ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md) bagian 6). Yang perlu ditambahkan karena ada service worker:

**Usulan I6: jendela contract minimal.** Klien dengan cangkang lama bisa bertahan sampai pengguna membuka aplikasi lagi, misalnya wali yang hanya membuka seminggu sekali. Karena itu migration contract (drop kolom, ganti nama, ubah tipe, ubah tanda tangan RPC) baru boleh diterapkan **paling cepat 14 hari** setelah frontend yang tidak memakainya lagi dirilis, dan tidak pernah dalam rilis yang sama. Tuliskan tanggal rilis expand di komentar migration contract agar mudah diperiksa saat review.

Contoh urutan aman untuk mengganti nama kolom:

| Rilis | Migration | Frontend |
| --- | --- | --- |
| 1 (expand) | Tambah kolom baru, trigger isi keduanya, backfill | Baca kolom baru dengan cadangan ke kolom lama |
| 2 | Tidak ada | Hanya memakai kolom baru |
| 3 (contract, ≥ 14 hari setelah rilis 2) | Hapus trigger dan kolom lama | Tidak berubah |

## 10. Keputusan terbuka

| Kode | Pertanyaan | Usulan |
| --- | --- | --- |
| I1 | Batasi koneksi Postgres langsung ke IP tertentu? | Ya, setelah langkah `db push` diputuskan tetap dari CI atau pindah ke laptop pemilik |
| I2 | Paket Supabase Pro atau dump manual terjadwal? | Pro sebelum data nyata satu semester masuk |
| I3 | Inventaris pengaturan dashboard | Ya, dokumen dulu, Terraform belakangan |
| I4 | Gerbang rilis untuk Cloudflare | Wajib sebelum domain dialihkan dari Vercel |
| I5 | Penanda versi di build | Ya, murah dan langsung berguna |
| I6 | Jendela contract 14 hari | Ya, tulis di aturan migration |

## 11. Rencana bertahap

| Tahap | Isi | Syarat | Bukti selesai |
| --- | --- | --- | --- |
| 1 | Penanda versi build (I5) + smoke membandingkan SHA | Tidak ada | Smoke gagal bila SHA tidak cocok |
| 2 | Jendela contract (I6) di aturan migration dan `check-migrations.mjs` bila bisa diotomatiskan | Tidak ada | Aturan tertulis, contoh di review |
| 3 | Workers Builds → `versions upload`; `release.yml` mendapat jalur Cloudflare (I4) | Branch `ai/claude-cloudflare` di-merge, token Cloudflare di environment `production` | Satu rilis Cloudflare lewat persetujuan, smoke, dan uji rollback |
| 4 | Alihkan domain ke Cloudflare, pindahkan URL Auth Supabase, lepas Vercel (D15) | Tahap 3 lulus | Smoke produksi hijau 7 hari |
| 5 | Inventaris dashboard (I3), keputusan I1 dan I2 | Pemilik | Dokumen inventaris diperiksa saat rilis |

## 12. Ukuran keberhasilan

- Tidak ada perubahan yang sampai ke pengguna tanpa melewati `verify` dan persetujuan pemilik.
- Rilis rusak pulih dalam < 5 menit tanpa tindakan manual.
- Tidak ada laporan "halaman kosong" atau "gagal memuat" sesudah rilis.
- Setiap migration contract punya rilis expand yang tayang ≥ 14 hari sebelumnya.
- Setiap pengaturan hosted bisa dicocokkan dengan repo atau inventaris.
