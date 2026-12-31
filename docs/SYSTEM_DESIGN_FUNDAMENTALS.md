# System Design Fundamentals: SI STIR HEBAT

Dibuat 23 Desember 2026. Dokumen ini menerapkan kerangka "System Design Fundamentals" (kebutuhan, estimasi kasar, RPS, penyimpanan, latensi, ketersediaan, skalabilitas, stateful/stateless, biaya) pada SI STIR HEBAT. Tujuannya menjawab satu pertanyaan sebelum memilih teknologi tambahan: **beban apa yang benar-benar harus ditangani sistem ini?**

Angka status terkini tetap di [PROJECT_STATUS.md](PROJECT_STATUS.md). Rincian cache, DNS, dan dashboard Supabase ada di [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md). Pemeriksaan pola arsitektur (modular monolith, saga, outbox, CQRS, dan lainnya) ada di [ARSITEKTUR_POLA_DESAIN.md](ARSITEKTUR_POLA_DESAIN.md). Dokumen ini tidak mengubah keputusan pemilik di [DECISIONS.md](DECISIONS.md).

> **Asumsi ukuran sekolah.** Dokumen referensi tidak menyebut jumlah murid. Estimasi di bawah memakai SD satu sekolah dengan **250 murid, 12 rombel, 20 guru/staf, 250 akun wali, 1 kepala sekolah, 2 administrator** (sekitar 525 akun). Bila angka nyata berbeda, kalikan hasilnya secara linear. Kesimpulan tidak berubah sampai sekitar 10 kali ukuran ini.

## 1. Kebutuhan

### Fungsional (ringkas, dari PRD)

| Domain | Contoh fitur | Pola beban |
| --- | --- | --- |
| Akun dan akses | Login email, 2FA TOTP, pendaftaran `pending`, penetapan peran, pencabutan sesi | Lonjakan pagi (login massal) |
| Kehadiran | Absensi murid (manual, impor Excel, antrean offline), absensi guru, laporan ketidakhadiran wali | Tulis terpusat 07.00-08.00 |
| Akademik | Jurnal, jadwal, modul ajar, materi/tugas, asesmen dan rekap (CSV/Excel/PDF), 7 Kebiasaan | Baca dominan, tulis oleh guru |
| Komunikasi | Pengumuman, pesan guru-wali, notifikasi otomatis | Baca dominan, sore/malam oleh wali |
| Administrasi | Supervisi empat tahap, dokumen sekolah, audit log, pengajuan perubahan data | Volume rendah, berkas besar |

### Non-fungsional

| Atribut | Target yang diusulkan | Dasar |
| --- | --- | --- |
| Keamanan dan privasi | Data anak hanya terlihat oleh peran berwenang; RLS di semua tabel | Aturan keras di [AGENTS.md](../AGENTS.md), [RBAC_MATRIX.md](RBAC_MATRIX.md) |
| Ketahanan data (durability) | Tidak ada data absensi/nilai yang hilang; RPO 24 jam, RTO 4 jam | Usulan di [DRAFT_RETENSI_DATA_ANAK.md](DRAFT_RETENSI_DATA_ANAK.md), menunggu pemilik |
| Ketersediaan | 99,5% pada jam sekolah (06.30-15.00 WITA, Senin-Sabtu) | Satu sekolah; gangguan singkat di luar jam sekolah dapat diterima |
| Latensi | Halaman berdata tampil < 1,5 detik di 4G; aksi simpan < 1 detik | Pengguna utama memakai ponsel |
| Kerja dalam jaringan buruk | Absensi tetap bisa dicatat saat sinyal putus | Antrean offline sudah ada |
| Kebenaran data | Kirim ulang tidak menggandakan baris; daftar terpotong selalu diberi tanda | `request_id` idempoten, sentinel `hasMore` |
| Retensi | Registri/absensi/nilai/jurnal: selama terdaftar + 5 tahun ajaran; audit 5 tahun; komunikasi dan bukti supervisi 1 tahun ajaran | [DECISIONS.md](DECISIONS.md) D12 |
| Biaya | Serendah mungkin; layak dibiayai sekolah negeri | Konteks SDN |

## 2. Estimasi kasar (back-of-the-envelope)

### Pengguna aktif

| Peran | Akun | Aktif harian | Pola |
| --- | --- | --- | --- |
| Murid | 250 | 30% (kelas atas, lewat ponsel orang tua) | Siang/sore |
| Wali | 250 | 50% | Pagi (laporan izin) dan malam |
| Guru/staf | 20 | 100% | Pagi (absensi) dan sepanjang jam sekolah |
| Kepsek + admin | 3 | 100% | Jam kerja |
| **Total** | **~525** | **~225 DAU** | |

### Permintaan per detik (RPS)

Satu sesi membuka sekitar 4 halaman. Satu halaman berdata memicu 3-6 permintaan (profil/peran, data utama, notifikasi, RPC ringkasan). Ambil **20 permintaan per sesi** dan rata-rata 1,5 sesi per pengguna aktif per hari.

- Harian: 225 x 1,5 x 20 = **~6.750 permintaan API per hari**.
- Rata-rata 12 jam aktif: 6.750 / 43.200 detik = **~0,16 RPS**.
- Puncak pagi (07.00-07.30): 20 guru membuka absensi + 120 wali mengecek atau melapor izin. 140 x 20 / 1.800 detik = **~1,6 RPS**.
- Lonjakan terburuk (satu kelas login bersamaan dalam 1 menit, 30 murid x 20): 600 / 60 = **~10 RPS**.

**Kesimpulan:** beban puncak sekitar 10 RPS. Ini 1-2 orde di bawah kemampuan satu instance PostgreSQL terkecil di Supabase. Throughput database bukan masalah. Yang berisiko adalah **batas laju Auth per IP**, karena satu kelas keluar lewat satu IP Wi-Fi yang sama (lihat [INFRA_SCALING_CACHE_DB.md](INFRA_SCALING_CACHE_DB.md)).

### Penyimpanan database

| Data | Rumus per tahun | Baris per tahun | Ukuran per tahun (dengan indeks, ~400 B/baris) |
| --- | --- | --- | --- |
| Catatan absensi murid | 250 murid x 200 hari | 50.000 | ~20 MB |
| Sesi absensi | 12 rombel x 200 hari | 2.400 | < 1 MB |
| 7 Kebiasaan (`habit_records`, satu baris per murid per hari, 7 indikator dalam satu array) | 250 murid x 365 hari | 91.000 | ~35 MB |
| Absensi guru | 20 x 200 | 4.000 | ~2 MB |
| Nilai asesmen | 250 x 10 mapel x 8 penilaian | 20.000 | ~8 MB |
| Notifikasi | 525 akun x 2 per hari x 200 | 210.000 | ~80 MB |
| Audit dan `*_events` | kira-kira satu event per tulis | ~350.000 | ~130 MB |
| **Total** | | **~0,7 juta baris** | **~280 MB per tahun** |

Dengan retensi 5 tahun ajaran, perkiraan atas sekitar **1,2-1,5 GB**. Notifikasi dan event audit menyumbang sekitar tiga perempat, jadi kebijakan pembersihan notifikasi lama (mis. yang sudah dibaca lebih dari 1 tahun ajaran) adalah pengungkit penyimpanan terbesar.

### Penyimpanan berkas (Storage)

Batas unggah di kode: lampiran 10 MB atau 5 MB ([Attachments.tsx](../src/components/ui/Attachments.tsx)), dokumen sekolah dan bukti supervisi 10 MB, impor absensi 2 MB.

| Bucket | Rumus per tahun | Perkiraan |
| --- | --- | --- |
| `class-material-files` | 20 guru x 2 berkas/minggu x 36 minggu x 1 MB | ~1,5 GB |
| `supervision-evidence` | 20 guru x 4 tahap x 3 berkas x 2 MB | ~0,5 GB |
| `school-documents` | 200 dokumen x 2 versi x 2 MB | ~0,8 GB |
| Lampiran laporan wali | 250 x 4 laporan x 0,5 MB | ~0,5 GB |
| **Total** | | **~3,3 GB per tahun** |

Bukti supervisi dan komunikasi hanya disimpan 1 tahun ajaran, sehingga yang menumpuk terutama materi dan dokumen.

### Bandwidth (egress)

- **Aset statis (HTML/JS/CSS):** sekitar 225 KB gzip untuk kunjungan pertama, lalu hampir nol karena `immutable` dan service worker. 525 pengguna x 2 perangkat x 0,3 MB per rilis = **~0,3 GB per rilis**. Dilayani CDN, bukan Supabase.
- **JSON API:** 6.750 permintaan x ~5 KB = 34 MB per hari, atau **~1 GB per bulan**.
- **Unduhan berkas:** materi dibuka sekitar 25 murid per kelas. 1,5 GB/tahun x 25 / 10 bulan = **~4 GB per bulan**. Ini komponen egress terbesar.
- **Total egress Supabase: ~5 GB per bulan.**

## 3. Latensi, throughput, dan konkurensi

| Jalur | Komponen latensi | Perkiraan |
| --- | --- | --- |
| Buka aplikasi (kunjungan ulang) | Service worker + cache browser | < 300 ms, bisa tanpa jaringan |
| Buka aplikasi (pertama) | CDN edge terdekat + 225 KB | 1-2 detik di 4G |
| Satu permintaan data | RTT ke region Supabase + RLS + kueri | 100-300 ms |
| Halaman berdata | 3-6 permintaan (sebagian paralel) | 0,3-1 detik |
| Ekspor PDF | Unduh modul PDF ~790 kB sekali, render di perangkat | 1-3 detik saat pertama |

Catatan:

- **Region adalah faktor latensi terbesar.** Project lama berada di Seoul (`ap-northeast-2`). Region project produksi `rsvoodhdxyrrprqogwop` perlu dicek di dashboard. Dari Gorontalo, Singapura (`ap-southeast-1`) memberi RTT lebih rendah daripada Seoul. Memindahkan region berarti project baru dan migrasi data, jadi putuskan **sebelum** data sekolah asli dimasukkan.
- **Jumlah permintaan per halaman lebih penting daripada kecepatan kueri.** Di 4G, setiap permintaan berurutan menambah satu RTT. Langkah yang sudah diambil: penghitung notifikasi paling sering sekali per 30 detik, dan RPC gabungan seperti `dashboard_overview`. Langkah berikutnya yang paling berdampak: menyimpan peran di satu konteks bersama (bukan per komponen di `useOwnRole`) agar perpindahan halaman tidak membaca `profiles` lagi.
- **Konkurensi tulis rendah dan terpartisi alami.** Satu sesi absensi per kelas per tanggal, ditulis oleh satu guru. Konflik ditangani dengan kolom revisi (optimistic concurrency) dan `request_id`, bukan kunci baris yang lama.

## 4. Ketersediaan, keandalan, dan ketahanan data

| Komponen | Titik gagal | Mitigasi yang ada | Celah |
| --- | --- | --- | --- |
| CDN (Vercel, beralih ke Cloudflare Workers per D15) | Hampir tidak ada; anycast global | Service worker menyimpan cangkang aplikasi | Pastikan Auth redirect URL ikut dipindah saat domain berganti |
| Supabase Auth | Batas laju per IP, kuota email bawaan | Dokumentasi pengaturan di dashboard | SMTP sendiri belum dipasang; batas laju belum dinaikkan |
| PostgreSQL | Satu instance, satu region | RLS, FK berindeks, migrasi immutable | **Backup harian dan uji restore belum terbukti** (gate 2 di PROJECT_STATUS) |
| Storage | Bergantung pada project yang sama | Bucket privat, akses lewat baris induk | Backup berkas tidak termasuk backup database |
| Jaringan sekolah | Sinyal putus di kelas | Antrean offline absensi | Halaman absensi harus sudah dibuka saat online |

**Keandalan (reliability)** di sini lebih banyak soal kebenaran daripada uptime: tulis idempoten, tanda "daftar terpotong", audit append-only, dan penolakan ekspor saat salah satu pembacaan gagal. Pola ini sudah ada dan diuji.

**Ketahanan data (durability)** adalah risiko terbesar saat ini. Paket Free tidak memiliki backup harian. Sebelum data sekolah asli masuk: aktifkan backup (paket Pro), uji restore ke staging sesuai [RUNBOOK_STAGING_DAN_MIGRASI.md](RUNBOOK_STAGING_DAN_MIGRASI.md), dan sediakan salinan berkas Storage secara terpisah.

## 5. Skalabilitas dan elastisitas

### Vertikal vs horizontal

| Lapisan | Strategi | Alasan |
| --- | --- | --- |
| Frontend statis | Horizontal, otomatis (CDN) | Tidak ada server; setiap edge melayani salinan berkas yang sama |
| PostgreSQL | **Vertikal** (naikkan compute bila perlu) | Beban ~10 RPS puncak. Read replica, sharding, atau cache terpisah menambah biaya dan kerumitan tanpa manfaat untuk satu sekolah |
| Auth | Dikelola Supabase | Yang perlu diatur hanya batas laju dan SMTP |

**Pemicu untuk naik kelas compute:** CPU database di atas 70% terus-menerus, koneksi mendekati batas, atau p95 permintaan di atas 500 ms di Reports. Sebelum itu terjadi, perbaiki kueri dan jumlah permintaan lebih dulu.

**Elastisitas** tidak dibutuhkan pada lapisan database: pola beban dapat diprediksi (jam sekolah, hari sekolah) dan kecil. Lapisan statis sudah elastis dari sisi penyedia CDN.

### Kapan arsitektur ini perlu berubah

| Skenario | Dampak | Respons |
| --- | --- | --- |
| 1 sekolah, 10x lebih besar (2.500 murid) | ~100 RPS puncak, ~3 GB DB/tahun | Tetap satu project; naikkan compute satu tingkat |
| 10-50 sekolah dalam satu kabupaten | Multi-tenant; RLS harus memuat `school_id` | Perubahan skema besar; putuskan model tenant (satu project per sekolah vs kolom tenant) |
| Integrasi WhatsApp Business / Google | Butuh rahasia di server | Edge Function sebagai satu-satunya pemegang token (sudah tercatat sebagai keputusan tertunda) |

## 6. Stateful vs stateless

| Bagian | Sifat | Implikasi |
| --- | --- | --- |
| SPA React di CDN | **Stateless** | Bisa disajikan dari mana saja; rilis = ganti berkas; rollback = sajikan versi lama |
| PostgREST/RPC Supabase | **Stateless** (identitas dibawa JWT per permintaan) | Tidak ada sesi server yang perlu disinkronkan |
| PostgreSQL + Storage | **Stateful**, satu-satunya sumber kebenaran | Semua upaya backup, migrasi, dan uji restore difokuskan di sini |
| Browser | State lokal: token sesi, antrean offline, personalisasi pintasan per perangkat | Logout otomatis 30 menit, pencabutan sesi oleh admin, dan "keluar dari semua perangkat" sudah ada. Antrean offline harus dikirim sebelum logout |

Keputusan penting yang perlu dipertahankan: **jangan menambah server aplikasi stateful** (mis. backend Node dengan sesi di memori). Semua otorisasi tetap di PostgreSQL lewat RLS dan RPC `SECURITY DEFINER` yang memeriksa peran di badan fungsi.

## 7. Performa vs biaya

Perkiraan beban tahunan dibandingkan batas paket. **Angka paket dapat berubah; cek halaman harga Supabase dan penyedia CDN sebelum memutuskan.**

| Sumber daya | Kebutuhan tahun 1 | Kebutuhan tahun 5 | Supabase Free (perkiraan) | Supabase Pro (perkiraan) |
| --- | --- | --- | --- | --- |
| Database | ~0,3 GB | ~1,5 GB | 0,5 GB | 8 GB |
| Storage berkas | ~3,3 GB | ~8 GB (setelah retensi) | 1 GB | 100 GB |
| Egress | ~5 GB/bulan | ~5-8 GB/bulan | 5 GB/bulan | 250 GB/bulan |
| MAU | ~525 | ~600 | 50.000 | 100.000 |
| Backup harian | Wajib | Wajib | Tidak ada | Ada (7 hari) |
| Jeda saat tidak aktif | Tidak boleh (libur semester) | | Dijeda setelah 1 minggu | Tidak |

**Kesimpulan biaya:**

1. Paket Free **cukup untuk UAT**, tetapi tidak untuk produksi: Storage berkas habis di tahun pertama, database penuh di tahun kedua, egress berada tepat di batas, tanpa backup, dan project dijeda saat libur sekolah.
2. **Supabase Pro** memenuhi seluruh kebutuhan 5 tahun dengan ruang lebih dari 5x. Ini satu-satunya biaya tetap yang wajib.
3. CDN statis (Vercel Hobby atau Cloudflare Workers) cukup di paket gratis untuk beban ini. Perhatikan syarat penggunaan non-komersial Vercel Hobby bila dioperasikan resmi oleh pihak ketiga.
4. Penghematan termurah: kompresi gambar sebelum unggah, pembersihan notifikasi lama, dan menjaga RPC gabungan agar halaman tidak memicu banyak permintaan.

## 8. Ringkasan dan tindakan

**Arsitektur saat ini sudah tepat untuk ukuran masalahnya:** SPA statis di CDN + Supabase (Auth, PostgREST, PostgreSQL dengan RLS, Storage). Tidak perlu microservice, cache terdistribusi, antrean pesan, atau read replica.

Risiko nyata, diurutkan:

| No | Risiko | Tindakan | Pemilik |
| --- | --- | --- | --- |
| 1 | Data hilang (tanpa backup terbukti) | Naik ke Supabase Pro, uji restore DB + Storage ke staging | Pemilik |
| 2 | Login massal ditolak (batas laju Auth per IP) | Naikkan batas sign-in dan token refresh di dashboard | Pemilik |
| 3 | Email pendaftaran/reset tidak terkirim | Pasang SMTP sendiri | Pemilik |
| 4 | Latensi tinggi karena region jauh | Cek region produksi; putuskan pindah sebelum data asli masuk | Pemilik |
| 5 | Storage dan egress melewati kuota Free | Ikut terselesaikan oleh tindakan 1 | Pemilik |
| 6 | Permintaan berulang per halaman | Satukan pembacaan peran ke konteks bersama; lanjutkan pemindahan `supabase.from()` ke `features/*/api` | Agen |
| 7 | Tabel notifikasi/audit tumbuh paling cepat | Rancang pembersihan notifikasi lama sesuai retensi | Agen, keputusan pemilik |

**Prinsip utama:** setiap arsitektur dimulai dari kebutuhan dan batasan. Untuk SI STIR HEBAT, batasannya adalah data anak yang sensitif, ponsel dengan sinyal tidak stabil, satu sekolah, dan anggaran kecil. Ini bukan masalah skala trafik.
