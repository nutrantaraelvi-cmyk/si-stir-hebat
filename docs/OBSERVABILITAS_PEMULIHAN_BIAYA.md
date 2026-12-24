# Observabilitas, pemulihan, dan biaya SI STIR HEBAT

Status: desain, 23 Desember 2026. Disusun dari kode, workflow, dan dokumen di repo, serta dokumentasi Supabase dan Cloudflare per tanggal ini.

Dokumen ini menjawab tiga pertanyaan:

1. **Observabilitas.** Bagaimana kita tahu sistem sedang sehat atau sakit?
2. **Pemulihan.** Bila rusak, berapa data yang boleh hilang dan berapa lama sistem boleh mati?
3. **Biaya.** Berapa ongkos operasinya, dan apa yang membuatnya naik?

Yang tidak diulang di sini:

- Target non-fungsional, estimasi RPS, dan tabel paket Free vs Pro: [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 1, 2, 4, dan 7.
- Langkah backup dan uji restore: [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 2, 3, dan 8.
- Tabel gejala dan tindakan saat gangguan: [RUNBOOK_OPERASIONAL.md](RUNBOOK_OPERASIONAL.md).
- Pengaturan dashboard Supabase, DNS, dan aturan uji beban: [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md).
- Rancangan workflow `smoke.yml`, `drift.yml`, dan `release.yml`: [ARSITEKTUR_CICD.md](ARSITEKTUR_CICD.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Ringkasan

| Bidang | Status | Inti |
| --- | --- | --- |
| Log server | **Ada** | Log Auth, PostgREST, Postgres, dan Storage di dashboard Supabase; audit aplikasi di `security_audit_events` |
| Log klien | **Celah** | `ErrorBoundary` menelan galat tanpa melapor; tidak ada penangan `window.onerror`/`unhandledrejection`. Galat di ponsel guru tidak terlihat oleh siapa pun |
| Metrik | **Ada**, di sisi penyedia | Supabase Reports (API, Auth, Database) dan Advisors. Tidak ada pengukuran latensi dari sisi pengguna |
| Trace terdistribusi | Tidak relevan | Hanya satu lompatan: browser → PostgREST → Postgres |
| SLI/SLO/error budget | **Celah** | Target 99,5% sudah diusulkan, tetapi smoke per jam terlalu jarang untuk mengukurnya (bagian 3.3) |
| Pemantauan dan alert | **Ada di kode, belum berjalan** (24 Des 2026) | Smoke dan cek drift belum pernah terdaftar karena branch default GitHub masih `ai/codex-foundation`; lihat [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) langkah 7 |
| Uji beban | **Ada**, sebagai aturan | Hanya jalur statis atau project staging; belum ada skrip |
| Backup | **Celah**, risiko terbesar | Paket Free: tanpa backup harian. Uji restore belum pernah dibuktikan |
| RTO/RPO | **Keputusan** tertunda | Usulan RPO 24 jam, RTO 4 jam; menunggu pemilik |
| Biaya | **Ada**, sebagai estimasi | Satu-satunya biaya tetap wajib: Supabase Pro |

## 2. Observabilitas: log

### 2.1 Log server (**Ada**)

| Sumber | Isi | Tempat melihat |
| --- | --- | --- |
| Supabase Auth | Login, refresh token, reset kata sandi, penolakan batas laju | Dashboard → Logs → Auth |
| PostgREST | Setiap permintaan Data API/RPC beserta status HTTP | Dashboard → Logs → API |
| Postgres | Galat SQL, kueri lambat, koneksi | Dashboard → Logs → Postgres, Reports → Database |
| Storage | Unggah/unduh dan status | Dashboard → Logs → Storage |
| `security_audit_events` | Kejadian keamanan aplikasi (append-only) | SQL oleh operator berwenang |

Log Supabase tidak perlu dipasang; sudah ada. Yang perlu diatur adalah **siapa yang membacanya dan kapan** (bagian 4).

Hosting berpindah ke Cloudflare Workers (D15). Worker di `worker/index.js` hanya menangani rute yang tidak cocok dengan berkas di `dist/`. Workers Logs bisa dinyalakan lewat `observability.enabled` di `wrangler.jsonc` dan menyimpan log 7 hari. **Usulan:** nyalakan setelah D15 selesai, dengan `redact_query_string: true` agar parameter URL tidak tersimpan. Nilainya terbatas, karena aset statis tidak lewat kode Worker.

### 2.2 Log klien (**Celah**)

Saat ini:

- [ErrorBoundary.tsx](../src/components/ui/ErrorBoundary.tsx) menampilkan layar "Halaman belum dapat ditampilkan", tetapi galatnya tidak dicatat ke mana pun.
- Tidak ada penangan `window.onerror` atau `unhandledrejection`.
- Galat API sudah dinormalisasi ke `ApiError.code` ([errors.ts](../src/lib/api/errors.ts)), tetapi hanya ditampilkan ke pengguna.

Akibatnya, kerusakan yang hanya terjadi di ponsel tertentu baru diketahui ketika guru mengeluh.

**Usulan** (perlu keputusan pemilik, bagian 9 O1). Pelaporan galat klien boleh dibangun hanya dengan batasan keras berikut:

| Aturan | Alasan |
| --- | --- |
| Hanya kirim: kode galat (`ApiError.code`), nama rute tanpa parameter, versi build, waktu, jenis peramban | Cukup untuk menemukan pola |
| Jangan kirim: isi permintaan/respons, baris data, teks input, nama murid, URL lengkap, token | Data anak tidak boleh keluar dari tabel yang dilindungi RLS |
| Pesan galat dibersihkan dari angka panjang, email, dan UUID sebelum dikirim | Pesan Postgres atau pustaka bisa memuat nilai |
| Tujuan: tabel milik sendiri (insert-only untuk `authenticated`, baca hanya admin) atau tidak sama sekali | Layanan pihak ketiga (Sentry, Datadog) berarti memindahkan data ke luar negeri dan butuh dasar pemrosesan |
| Batas laju di sisi klien (mis. maks. 5 laporan per sesi) | Galat berulang tidak boleh membanjiri database |
| Retensi pendek (mis. 30 hari) | Log teknis tidak perlu disimpan selama data akademik |

Ini butuh migrasi baru, jadi mengikuti jalur migrasi biasa (lokal → CI → staging → persetujuan pemilik).

## 3. Observabilitas: metrik dan SLO

### 3.1 Sinyal emas (golden signals)

| Sinyal | Arti di SI STIR HEBAT | Sumber saat ini | Ambang perhatian |
| --- | --- | --- | --- |
| Latensi | Waktu respons Data API/RPC | Supabase Reports → API | p95 > 500 ms (pemicu di [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 5) |
| Trafik | Permintaan per detik, login per menit | Reports → API dan Auth | Jauh di atas estimasi ~10 RPS puncak berarti ada perulangan di klien |
| Galat | Rasio 5xx dan 429 | Logs → API dan Auth | 429 di Auth saat jam masuk = batas laju per IP habis |
| Saturasi | CPU, koneksi, ukuran DB dan Storage | Reports → Database, Usage | CPU > 70% terus-menerus; kuota > 80% |

### 3.2 p50, p95, p99

Persentil lebih jujur daripada rata-rata. Rata-rata 200 ms bisa menyembunyikan 5% permintaan yang butuh 3 detik, dan 5% itu biasanya guru di kelas dengan sinyal terburuk.

- **Sisi server:** Supabase Reports menampilkan distribusi latensi API. Cukup untuk sekarang.
- **Sisi pengguna (Celah):** tidak ada pengukuran. Latensi yang dirasakan guru = RTT jaringan + server + render. **Usulan:** bila O1 disetujui, laporan klien yang sama boleh membawa durasi muat halaman berdata (angka saja, tanpa isi), lalu p50/p95/p99 dihitung per minggu.

### 3.3 SLI, SLO, dan error budget

| Istilah | Definisi untuk proyek ini |
| --- | --- |
| SLI | Persentase pemeriksaan smoke yang lulus pada jam sekolah |
| SLO (usulan) | 99,5% pada jam sekolah (06.30-15.00 WITA, Senin-Sabtu) |
| Error budget | Sisa 0,5% yang boleh gagal |

Hitungan budget:

- Jam sekolah per minggu: 8,5 jam × 6 hari = 51 jam = 3.060 menit.
- 0,5% × 3.060 menit = **~15 menit gangguan per minggu**, atau ~66 menit per bulan.

**Temuan penting:** smoke saat ini berjalan **sekali per jam** (`17 * * * *`) dengan satu ulangan 2 menit kemudian. Gangguan 40 menit bisa jatuh di antara dua sampel dan tidak tercatat sama sekali. Deteksi terlambat bisa mencapai ~60 menit. Dengan resolusi itu, SLO 15 menit per minggu **tidak bisa diukur maupun dibuktikan**. Jadwal GitHub Actions juga bisa tertunda saat beban tinggi.

Pilihan (bagian 9 O2, **opsi B diterapkan 23 Desember 2026**):

| Opsi | Resolusi | Biaya | Catatan |
| --- | --- | --- | --- |
| A. Tetap per jam, turunkan SLO menjadi "deteksi < 1 jam" | 60 menit | Nol | Jujur, tetapi bukan SLO ketersediaan |
| B. Smoke tiap 10 menit, hanya pada jam sekolah | 10 menit | Nol (repo publik) | Dua baris cron UTC, karena pagi WITA (UTC+8) jatuh pada hari sebelumnya di UTC: `*/10 22-23 * * 0-5` dan `*/10 0-7 * * 1-6` (06.00-15.59 WITA, Senin-Sabtu). Issue tetap satu per insiden, komentar maks. sekali per jam |
| C. Layanan uptime eksternal gratis | 1-5 menit | Nol sampai kecil | Pihak ketiga; hanya boleh memeriksa URL publik, tanpa kunci |

**Rekomendasi:** B. Tidak menambah layanan baru, dan smoke sudah tidak membawa data.

Zona waktu sekolah: **WITA** (keputusan pemilik, 23 Desember 2026). Komentar jadwal di workflow masih ditulis dalam WIB; jam UTC-nya tetap benar, hanya labelnya. Semua jadwal baru dan target SLO memakai WITA.

Error budget dipakai untuk keputusan, bukan hanya laporan: bila budget minggu ini habis, rilis fitur berikutnya ditahan sampai penyebabnya dipahami.

### 3.4 Trace terdistribusi: kenapa tidak

Trace (Jaeger, OpenTelemetry) berguna ketika satu permintaan melewati banyak layanan. Di sini permintaan langsung dari browser ke PostgREST lalu ke Postgres, tanpa layanan perantara milik sendiri ([KOMUNIKASI_LAYANAN.md](KOMUNIKASI_LAYANAN.md) bagian 2.3). Log API Supabase sudah memberi cukup jejak untuk satu lompatan itu. Trace baru relevan bila Edge Function (B2) dipasang dan memanggil layanan pihak ketiga.

## 4. Pemantauan dan alert (**Ada di kode, belum berjalan**)

> Dicek 24 Desember 2026: `smoke.yml` dan `drift.yml` belum pernah berjalan. GitHub hanya menjalankan jadwal dari branch default, yang masih `ai/codex-foundation`. Sampai pemilik mengubahnya ke `main` dan mengisi `PRODUCTION_URL`, gangguan produksi tidak menghasilkan alert.

| Workflow | Jadwal | Memeriksa | Alert |
| --- | --- | --- | --- |
| `smoke.yml` | Tiap 10 menit pada jam sekolah WITA; per jam (menit ke-17) di luar itu | HTML beranda, fallback `/login`, modul JS utama, penolakan anonim Data API (SQLSTATE `42501`) | Gagal 2 kali berturut-turut → issue `smoke-produksi` (komentar maks. sekali per jam selama terbuka); pulih → issue ditutup |
| `drift.yml` | Harian 07.00 WITA | Skema produksi vs migrasi di repo | Ada drift → issue; hilang → ditutup. Isi diff tidak ditulis, hanya jumlah baris |
| `security.yml` | Mingguan, Senin 05.00 WITA | `npm audit` dependensi produksi | Gagal → status workflow |

**Aturan alert di repo publik:** issue dan log Actions bisa dibaca siapa saja. Alert hanya boleh memuat status, waktu, dan tautan run. Jangan pernah menulis isi respons, baris data, pesan galat Postgres mentah, atau nama pengguna.

**Celah:** issue GitHub hanya terlihat bila seseorang membuka GitHub. **Usulan:** pemilik mengaktifkan notifikasi email GitHub untuk label `smoke-produksi` dan drift, agar alert sampai ke orang tanpa layanan baru.

Yang belum dipantau dan perlu dicek manual oleh pemilik:

| Hal | Di mana | Seberapa sering |
| --- | --- | --- |
| Kuota (DB, Storage, egress, MAU) | Supabase → Usage | Bulanan |
| Advisors (keamanan dan performa) | Supabase → Advisors | Setelah setiap migrasi, dan bulanan |
| Lonjakan 429 di Auth | Logs → Auth | Minggu pertama tahun ajaran dan saat ujian |
| Backup terakhir berhasil | Database → Backups (setelah Pro) | Mingguan |

## 5. Uji beban dan kapasitas

Aturan yang berlaku tetap seperti di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md): uji jalur statis terhadap URL preview, dan **jangan** uji beban login/API terhadap Supabase produksi.

**Usulan:** satu skrip k6 di `tools/` (tidak berjalan di CI) dengan dua skenario:

| Skenario | Target | Beban | Lulus bila |
| --- | --- | --- | --- |
| Statis | URL preview | 200 pengguna virtual, 2 menit | p95 < 500 ms, galat 0% |
| Jam masuk | Project **staging** dengan akun uji | 30 login dalam 60 detik dari satu IP, lalu buka absensi | Tidak ada 429; p95 API < 500 ms |

Skenario kedua membuktikan risiko nomor 2 di SYSTEM_DESIGN (batas laju Auth per IP) sebelum hari pertama sekolah, bukan pada hari itu.

## 6. Pemulihan: backup, RPO, dan RTO

### 6.1 Definisi

| Istilah | Arti | Usulan ([DRAFT_RETENSI_DATA_ANAK.md](DRAFT_RETENSI_DATA_ANAK.md)) |
| --- | --- | --- |
| RPO (Recovery Point Objective) | Data maksimal yang boleh hilang, diukur dalam waktu | 24 jam |
| RTO (Recovery Time Objective) | Waktu maksimal dari gangguan sampai pulih | 4 jam |

### 6.2 RPO nyata per paket

| Paket | Backup | RPO nyata | Catatan |
| --- | --- | --- | --- |
| Free (saat ini) | Tidak ada backup otomatis | **Tidak terbatas.** Bila project rusak atau terhapus, semua data hilang | Supabase menyarankan project Free mengekspor data sendiri dengan `supabase db dump` dan menyimpannya di luar |
| Pro | Harian, 7 hari terakhir | ≤ 24 jam, **memenuhi usulan** | Biaya sudah termasuk paket |
| Pro + PITR 7 hari | WAL tiap ~2 menit | ≤ 2 menit | ~USD 100/bulan + wajib compute Small. Backup harian berhenti saat PITR aktif |

**Penting:** backup database Supabase **tidak memuat berkas Storage**, hanya metadatanya. Restore backup lama tidak mengembalikan berkas yang sudah terhapus. Bukti supervisi dan dokumen sekolah perlu salinan terpisah.

**Rekomendasi:** Pro dengan backup harian. PITR tidak sepadan untuk satu sekolah: absensi satu hari masih bisa dicatat ulang dari buku kelas, dan biayanya 4-5 kali paket Pro.

### 6.3 Langkah darurat selama masih Free (**Usulan**, segera)

Sampai paket naik, RPO bisa dibatasi dengan dump manual:

1. Seminggu sekali dan setelah setiap migrasi, pemilik menjalankan tiga perintah dump di [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 2 (`--role-only`, skema, lalu `--use-copy --data-only`). **Satu `db dump` tanpa opsi hanya berisi skema, tanpa data dan tanpa role.** Bila hanya perintah itu yang dijalankan, sekolah merasa punya backup padahal datanya tidak ada.
2. Prasyarat: Docker Desktop berjalan, karena CLI menjalankan `pg_dump` di dalam kontainer.
3. Hasilnya dienkripsi dan disimpan di penyimpanan milik sekolah, di luar repo.
4. Berkas Storage diunduh terpisah dengan jadwal yang sama.
5. Sekali saja, buktikan dump bisa dipulihkan ke project uji. Dump yang belum pernah dipulihkan belum bisa disebut backup.

**Jangan** menjalankan dump di GitHub Actions. Repo publik, dan artefak atau log workflow bisa dibuka orang lain. Dump berisi data anak.

### 6.4 RTO realistis

RTO bukan hanya durasi restore. Komponennya:

| Tahap | Perkiraan saat ini | Setelah perbaikan |
| --- | --- | --- |
| Deteksi | Sebelum O2: sampai ~60 menit | ≤ ~12 menit pada jam sekolah (O2-B, sudah diterapkan); di luar jam sekolah tetap ~60 menit |
| Diagnosis dan keputusan | Tidak diketahui; belum ada latihan | 30 menit dengan runbook |
| Restore DB | Bergantung ukuran; DB < 1 GB biasanya cepat, project tidak bisa diakses selama proses | Sama |
| Pulihkan berkas Storage dan cocokkan metadata | Belum ada prosedur teruji | Sesuai runbook bagian 3 |
| Smoke + satu alur per peran | 15-30 menit | Sama |

Dengan angka di atas, RTO 4 jam **masuk akal tetapi belum terbukti**. Bukti satu-satunya adalah latihan.

### 6.5 Latihan pemulihan (**Usulan**)

- Setelah naik Pro: restore backup terbaru ke project staging, ikuti [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 3, catat durasi tiap tahap di tabel 6.4.
- Ulangi tiap awal semester.
- Catat hasil (durasi, masalah, perbaikan runbook) di `docs/qa-logs/`, tanpa data murid.

### 6.6 Ketersediaan tinggi (HA)

Satu instance Postgres di satu region sudah sesuai ukuran masalah ([SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 5). Read replica atau multi-region tidak dibutuhkan. HA yang murah dan sudah ada:

- Cangkang aplikasi tetap terbuka dari cache service worker saat CDN atau jaringan bermasalah.
- Antrean absensi offline ([offline-queue.ts](../src/features/attendance/offline-queue.ts)) menahan catatan sampai server kembali.
- Rollback frontend = sajikan deployment sebelumnya (stateless).

## 7. Biaya

### 7.1 Komponen

| Komponen | Biaya | Sumber pertumbuhan |
| --- | --- | --- |
| Compute dan database | Termasuk Pro (kredit compute menutup instance terkecil) | Naik hanya bila CPU > 70% terus-menerus |
| Storage berkas | Termasuk Pro sampai kuota | Foto bukti tanpa kompresi |
| Egress | Termasuk Pro sampai kuota | Unduhan berkas berulang, PDF |
| Log query | Kuota 1.000 GB scan per bulan di semua paket | Polling API log dari skrip; tidak relevan untuk pemakaian dashboard biasa |
| CDN statis | Paket gratis (Vercel Hobby atau Cloudflare Workers) | Praktis nol untuk beban ini |
| PITR (tidak direkomendasikan) | ~USD 100/bulan + compute Small | Tidak ditutup oleh spend cap |

Harga di atas dari dokumentasi Supabase per Desember 2026. **Cek halaman harga sebelum memutuskan.**

### 7.2 Biaya per permintaan dan per pengguna

Dengan Pro sekitar USD 25/bulan dan estimasi beban dari SYSTEM_DESIGN bagian 2:

- Permintaan per bulan: ~6.750/hari × 30 = **~200.000**.
- Biaya per 1.000 permintaan: 25 / 200 = **~USD 0,125**.
- Biaya per pengguna aktif harian (225 DAU) per bulan: **~USD 0,11**.
- Biaya per akun (525) per bulan: **~USD 0,05**.

Kesimpulannya, biaya ditentukan oleh **paket tetap**, bukan oleh volume. Mengurangi permintaan tidak menurunkan tagihan selama masih di dalam kuota. Optimasi permintaan tetap berguna untuk latensi dan baterai ponsel, bukan untuk uang.

### 7.3 Kontrol biaya (**Usulan**)

- Biarkan **spend cap** Supabase aktif. Kuota yang terlampaui menghasilkan peringatan dan masa tenggang, bukan tagihan kejutan.
- Kompresi gambar di klien sebelum unggah (penghematan Storage dan egress terbesar).
- Pembersihan notifikasi lama sesuai retensi (risiko nomor 7 di SYSTEM_DESIGN).
- Tinjau Usage tiap bulan bersama metrik di bagian 4.

## 8. Teknologi di referensi: padanan di proyek ini

| Teknologi | Fungsi | Di SI STIR HEBAT |
| --- | --- | --- |
| Prometheus | Mengumpulkan metrik dari server | Tidak ada server milik sendiri; Supabase Reports menggantikannya |
| Grafana | Dasbor metrik | Dashboard Supabase dan Cloudflare sudah cukup untuk satu sekolah |
| Jaeger / OpenTelemetry | Trace terdistribusi | Tidak relevan (bagian 3.4) |
| Datadog / Sentry | Log, APM, pelacakan galat | Tidak; data anak tidak dikirim ke pihak ketiga tanpa keputusan pemilik (O1) |
| k6 | Uji beban | **Usulan** (bagian 5), staging saja |
| AWS / Google Cloud | Infrastruktur | Tidak dipakai; Supabase + CDN |

## 9. Keputusan terbuka untuk pemilik

| Kode | Pertanyaan | Rekomendasi |
| --- | --- | --- |
| O1 | Boleh mencatat galat klien ke tabel sendiri dengan batasan di bagian 2.2? | Ya, tabel sendiri, tanpa pihak ketiga, retensi 30 hari |
| O2 | Resolusi smoke: per jam, tiap 10 menit di jam sekolah, atau layanan eksternal? | **Diterapkan 23 Desember 2026:** opsi B, di `smoke.yml` |
| O3 | Tetapkan RPO 24 jam dan RTO 4 jam? | Ya, dengan Pro dan backup harian; tanpa PITR |
| O4 | Siapa penerima alert dan siapa yang memegang akses restore? | **Diputuskan 23 Desember 2026: administrator.** Lihat 9.1 |

### 9.1 Akibat keputusan O4 (administrator pegang kendali)

Administrator sekolah menerima alert dan memegang akses restore. Akibatnya:

| Hal | Yang perlu disiapkan |
| --- | --- |
| Alert | Akun GitHub administrator diberi akses ke repo dan menyalakan notifikasi email untuk label `smoke-produksi` dan drift |
| Restore dan backup | Administrator menjadi anggota organisasi Supabase dengan peran yang bisa melihat Backups dan memulai restore. Peran aplikasi `administrator` **tidak** memberi akses ini; keduanya akun terpisah |
| Dump mingguan (6.3) | Dijalankan administrator, termasuk menyimpan hasil terenkripsi |
| Cadangan | Pemilik tetap memegang akses yang sama sebagai cadangan bila administrator berhalangan, agar tidak ada satu orang sebagai titik gagal tunggal |
| Latihan restore (6.5) | Dipimpin administrator, didampingi agen untuk pencatatan |

## 10. Rencana bertahap

| Tahap | Isi | Pemilik | Syarat |
| --- | --- | --- | --- |
| 1 | Dump mingguan manual selama masih Free (6.3) | Administrator | Segera |
| 2 | Naik ke Pro; verifikasi backup harian muncul | Pemilik | Sebelum data sekolah asli |
| 3 | Latihan restore pertama ke staging; isi tabel 6.4 | Administrator + agen | Setelah tahap 2 |
| 4 | Notifikasi email untuk issue alert | Administrator | Kapan saja |
| 5 | Smoke tiap 10 menit di jam sekolah | Agen | **Selesai** 23 Desember 2026 |
| 6 | Pelaporan galat klien (migrasi + `ErrorBoundary` + penangan global) | Agen | O1 disetujui |
| 7 | Skrip k6 dan uji jam masuk di staging | Agen | Project staging tersedia |
| 8 | Workers Logs dengan `redact_query_string` | Agen | D15 selesai |

## 11. Ukuran keberhasilan

- Gangguan pada jam sekolah terdeteksi dalam ≤ 10 menit dan tercatat di issue.
- SLO 99,5% bisa dihitung dari data, bukan diperkirakan.
- Satu latihan restore berhasil per semester, dengan durasi tercatat di bawah RTO.
- Backup terakhir tidak pernah lebih tua dari 24 jam.
- Galat klien yang berulang ditemukan dari laporan sebelum ada keluhan pengguna.
- Biaya bulanan tetap di paket Pro tanpa add-on.

**Prinsip utama:** desain sistem yang baik berarti tahu apa yang dipakai, kenapa dipakai, dan apa kompromi yang diambil. Untuk SI STIR HEBAT, kompromi terbesar adalah memilih backup harian dan pemantauan sederhana yang bisa dirawat satu orang, bukan tumpukan alat observabilitas yang dibuat untuk ratusan layanan.
