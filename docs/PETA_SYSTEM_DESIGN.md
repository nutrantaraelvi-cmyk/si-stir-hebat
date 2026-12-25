# Peta system design: 40 topik dan posisi SI STIR HEBAT

Dicek ke kode 24 Desember 2026, di atas branch launch `ai/claude-unslop-dashboard` (`fda0c59`). Daftar topiknya mengikuti kurikulum [designed-to-scale](https://designed-to-scale.vercel.app/) (9 bab, 40 pelajaran). Alasan rinci ada di dokumen yang ditautkan; berkas ini hanya peta.

**Kesimpulan:** arsitektur SPA statis + Supabase sudah sesuai untuk satu sekolah (perkiraan puncak sekitar 10 permintaan per detik). Yang kurang adalah kesiapan operasi: backup, pemantauan yang benar-benar berjalan, urutan rilis, dan uji dengan akun nyata.

Arti status:

- **Ada**: diterapkan di kode dan diuji lokal. Belum berarti lulus UAT.
- **Sebagian**: ada, dengan celah yang disebut.
- **Kurang**: dibutuhkan, belum terpenuhi.
- **Tidak dipakai**: sengaja, karena tidak sebanding untuk satu sekolah.

## 1. Foundations

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| How a Request Travels | Ada | Browser → CDN untuk berkas, browser → Supabase untuk data. Tidak ada server sendiri |
| Latency & Throughput | Sebagian | Region produksi belum dicatat, dan latensi di ponsel pengguna belum diukur |
| Napkin Math | Ada | [SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md) bagian 2. Asumsi 250 murid perlu diganti angka sekolah |

## 2. Scaling

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| Vertical vs Horizontal | Ada | Frontend lewat CDN; database dinaikkan kelasnya hanya bila CPU terus di atas 70% |
| Load Balancing | Tidak dipakai | Ditangani CDN dan Supabase |
| Stateless Services | Ada | Identitas dibawa JWT pada setiap permintaan |
| Caching | Ada | Aset `immutable` dan service worker. Respons data anak sengaja tidak di-cache |
| Content Delivery | Sebagian | Konfigurasi Cloudflare siap, situsnya belum tayang (D15) |

## 3. Data & Storage

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| SQL vs NoSQL | Ada | PostgreSQL; relasi murid, kelas, dan wali cocok untuk SQL |
| Indexes | Ada | Semua foreign key berindeks. Tinjau ulang setelah satu semester data nyata |
| Storage Engines | Tidak dipakai | Mesin bawaan PostgreSQL sudah cukup |
| Replication | **Kurang** | Replika baca tidak perlu, tetapi **backup dan uji restore belum terbukti** |
| Sharding | Tidak dipakai | Perkiraan 0,3 GB per tahun muat di satu database |
| Consistent Hashing | Tidak dipakai | Tidak ada shard |
| Unique IDs at Scale | Ada | UUID; ID dari klien menjadi kunci anti-ganda |
| CAP & Consistency | Ada | Server konsisten; absensi boleh dicatat offline lalu dicocokkan ([SISTEM_TERDISTRIBUSI.md](SISTEM_TERDISTRIBUSI.md)) |
| Consensus & Leaders | Tidak dipakai | Hanya satu database utama |
| Transactions & Isolation | Ada | Satu RPC satu transaksi, ditambah kolom `revision` |
| Files & Media | Sebagian | Bucket privat dengan batas ukuran. Kompresi gambar dan backup berkas belum ada |

## 4. Communication

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| REST, RPC & GraphQL | Ada | REST untuk baca, RPC untuk aksi penting. GraphQL tidak dipakai |
| Message Queues | Tidak dipakai | Hanya antrean absensi offline di perangkat |
| Pub/Sub & Events | Ada | Trigger database membuat notifikasi dan audit |
| Real-time Updates | Tidak dipakai | Hitungan notifikasi diperbarui paling sering tiap 30 detik ([KOMUNIKASI_LAYANAN.md](KOMUNIKASI_LAYANAN.md)) |

## 5. Reliability

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| Redundancy & Failover | **Kurang** | Satu project Supabase. Yang dibutuhkan pemulihan teruji, bukan failover |
| Rate Limiting | Sebagian | Batas login per IP bisa habis saat satu sekolah memakai satu Wi-Fi; Turnstile belum aktif |
| Timeouts & Retries | Sebagian | Batas 15 detik untuk semua permintaan. `denganRetry` belum dipakai halaman |
| Observability | **Kurang** | Smoke dan drift ada di kode tetapi belum pernah berjalan; galat di ponsel tidak tercatat |

Kegagalan satu halaman tidak lagi menjatuhkan navigasi (`PageErrorBoundary`, 24 Desember 2026). Rincian: [KETAHANAN_SISTEM.md](KETAHANAN_SISTEM.md).

## 6. Architecture

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| Monolith vs Microservices | Ada | Monolit modular per fitur; akses data belum semuanya pindah ke `features/*/api` |
| Service Discovery | Tidak dipakai | Hanya satu backend |
| Sagas & Distributed Tx | Sebagian | Unggah berkas punya langkah pembatalan; penyapu berkas yatim belum ada |
| Batch & Stream Processing | Tidak dipakai | Impor Excel cukup. Pengingat terjadwal ada di branch `ai/claude-pengingat-terjadwal`, belum digabung |

## 7. Security

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| Authentication | Sebagian | Email + 2FA. Email Auth butuh SMTP sendiri agar sampai ke wali |
| Authorization | Ada | RLS di semua tabel dan pemeriksaan peran di RPC. Uji lima peran dengan akun nyata belum dilakukan |
| Encryption & Secrets | Ada | HTTPS dan HSTS; tidak ada kunci rahasia di frontend; gitleaks di CI |

## 8. Shipping

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| Testing | Sebagian | Unit, database, dan browser dengan API tiruan. UAT akun nyata belum ada |
| CI/CD & Deployments | **Kurang** | CI berjalan. Jalur Cloudflare langsung tayang saat merge, tanpa gerbang rilis ([ARSITEKTUR_INFRA_DEPLOYMENT.md](ARSITEKTUR_INFRA_DEPLOYMENT.md) I4) |

## 9. Whole Systems

| Topik | Status | Di proyek ini |
| --- | --- | --- |
| HLD & LLD | Ada | [desain-sistem/](desain-sistem/README.md) dan dokumen `ARSITEKTUR_*` |
| URL Shortener | Tidak dipakai | Tidak ada kebutuhan |
| News Feed | Ada | Pengumuman dan notifikasi; satu baris per penerima masih wajar untuk ratusan akun |
| Chat System | Ada | Pesan guru dan wali, tanpa pengiriman seketika |

## Yang harus ditutup, berurutan

| No | Kekurangan | Siapa | Kapan |
| --- | --- | --- | --- |
| 1 | Supabase produksi tidak aktif; backup dan uji restore belum ada | Pemilik | Sebelum langkah lain |
| 2 | SMTP sendiri dan batas laju Auth | Pemilik | Sebelum pendaftaran wali |
| 3 | Migration belum diterapkan ke produksi | Agen, setelah backup ada | Sebelum alamat aplikasi dibagikan. Sesudah rilis pertama: backup, migration, lalu promote (D21) |
| 4 | Project staging | Pemilik | Sebelum data nyata pertama masuk (D20) |
| 5 | Branch default ke `main` dan variabel smoke | Pemilik | Sebelum hari pertama |
| 6 | UAT lima peran | Pemilik + agen | Sebelum data sekolah masuk |
| 7 | Kompresi gambar | Agen | Setelah launch |

Pencatatan galat klien sedang dikerjakan di branch `ai/claude-privasi-galat`. Keputusan D16-D35 ada di [DECISIONS.md](DECISIONS.md).

Langkah rincinya di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md).

## Kapan peta ini perlu ditinjau

Tinjau ulang bila aplikasi dipakai lebih dari satu sekolah, bila ada integrasi WhatsApp Business atau Google, atau bila latensi p95 terus di atas 500 ms.
