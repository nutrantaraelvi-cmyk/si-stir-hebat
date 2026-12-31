# Dokumen acuan edisi proyek

Disusun 31 Desember 2026 dari kode commit `8f7ea75`, 66 berkas migration, dan [keputusan pemilik](../DECISIONS.md) sampai D41.

Folder ini berisi tujuh dokumen rancangan SI STIR HEBAT yang sudah disesuaikan dengan aplikasi yang benar-benar dibangun. Susunan babnya mengikuti dokumen asli supaya mudah dibandingkan. Isinya diganti di tempat yang sudah berubah karena keputusan pemilik, dan setiap kebutuhan diberi status. Subbab yang isinya tidak berubah diringkas atau digabung di bab induknya.

| Berkas | Dokumen asal | Yang paling banyak berubah |
| --- | --- | --- |
| [01-PRD.md](01-PRD.md) | PRD v1.0, 30 Oktober 2026 | Login, pembuatan akun, arsitektur teknis, integrasi, strategi rilis |
| [02-UI-UX.md](02-UI-UX.md) | UI/UX Blueprint v1.0 | Palet, huruf, sitemap per peran, batas lebar layar |
| [03-DATABASE.md](03-DATABASE.md) | Database Blueprint v1.0 | Nama tabel, supervisi, bucket, Excel |
| [04-RBAC.md](04-RBAC.md) | RBAC Matrix, cakupan informasi | Peran tunggal per akun, kewenangan persetujuan |
| [05-API.md](05-API.md) | API Specification, cakupan informasi | 14 kelompok API dipetakan ke tabel dan RPC Supabase |
| [06-ARSITEKTUR-SISTEM.md](06-ARSITEKTUR-SISTEM.md) | System Architecture Document v1.0 | Hosting, backend, backup, lingkungan |
| [07-RINGKASAN-DAN-PROMPT-DESAIN.md](07-RINGKASAN-DAN-PROMPT-DESAIN.md) | Ringkasan proyek dan Master Prompt Stitch | Lima peran, pengisi 7 Kebiasaan, prompt desain ditulis ulang |

## Cara membaca status

| Status | Arti |
| --- | --- |
| **Ada** | Sudah berjalan di kode dan migration, serta diuji dengan API tiruan atau PGlite. Belum berarti lulus uji pengguna sekolah (UAT). |
| **Berubah** | Ada, tetapi cara kerjanya berbeda dari dokumen asli. Bila tidak ada nomor keputusan, perbedaan itu keadaan kode dan belum tentu disetujui pemilik. |
| **Belum ada** | Masih dibutuhkan, belum dibuat atau belum masuk branch utama. |
| **Tidak dikerjakan** | Dikeluarkan dari cakupan oleh keputusan pemilik. |
| **Menunggu sekolah** | Butuh dokumen, data, atau keputusan sekolah sebelum bisa dibuat. |

Padanannya di [desain sistem](../desain-sistem/README.md): *Belum ada* sama dengan *Celah*, *Menunggu sekolah* sama dengan *Keputusan*.

## Kedudukan folder ini

1. Aturan keras di `AGENTS.md`.
2. [Keputusan pemilik](../DECISIONS.md).
3. PRD, SAD/API, lalu Blueprint di [references/](../references/README.md), yaitu teks aslinya.
4. Kode, migration, dan tes.

Folder ini **ringkasan pembacaan**, bukan tingkat otoritas baru. Teks asli di `references/` tidak diubah. Jika folder ini berbeda dari `DECISIONS.md` atau migration, folder ini yang diperbaiki.

Angka yang sering berubah, seperti jumlah tes dan status gerbang rilis, sengaja tidak disalin. Lihat [PROJECT_STATUS.md](../PROJECT_STATUS.md) dan [GO_LIVE_2027-01.md](../GO_LIVE_2027-01.md).

## Perubahan terbesar dari dokumen asli

| Rancangan awal | Yang berlaku sekarang | Dasar |
| --- | --- | --- |
| Backend Next.js, monorepo, Zod | Aplikasi React + Vite yang bicara langsung ke Supabase | D4 |
| Hosting Vercel | Cloudflare Workers | D15 |
| Login NISN atau NIP | Login email dan kata sandi | D10 |
| Akun hanya dibuat admin | Pengguna boleh mendaftar, admin memeriksa lalu mengaktifkan. Ditutup selama fase guru | D9, D19 |
| Kata sandi dipulihkan lewat admin | Tautan pemulihan lewat email | D10, D18 |
| Admin ikut memverifikasi dokumen guru | Hanya kepala sekolah yang memutuskan | D31 no. 23 |
| Murid mengisi 7 Kebiasaan (SAD, Ringkasan) | Wali mengisi, guru memvalidasi, murid membaca | D6 |
| Bintang, streak, achievement | Tidak ada peringkat atau hukuman, bintang belum dibuat | D6 |
| Tujuh tabel supervisi dengan instrumen bebas | Satu tabel, empat tahap, tiga aspek berskor 1-4 | D30 |
| Google Drive, Google Sheets, WhatsApp Business | Google Drive dan WhatsApp Business tidak dikerjakan, Google Sheets belum dijadwalkan | D31 no. 32 |
| Backup otomatis penyedia | Supabase tetap paket Free, backup dibuat sendiri dengan `pg_dump` | D17 |

## Perbedaan yang belum diputuskan pemilik

Kode berbeda dari dokumen asli pada hal berikut, dan belum ada nomor keputusannya. Kode tidak otomatis benar. Selama belum diputuskan, perilaku sekarang dipertahankan.

| Dokumen asli meminta | Keadaan sekarang | Rincian |
| --- | --- | --- |
| Dokumen guru menerima PPTX | Ditolak, hanya materi kelas yang menerima PPTX | [01](01-PRD.md) 5.3 |
| Admin bisa menonaktifkan akun | Baru bisa mencabut sesi dan memutus tautan | [01](01-PRD.md) 6.2 |
| Impor Excel untuk guru dan siswa | Baru absensi siswa | [01](01-PRD.md) 4.5 |
| Setiap ekspor memuat identitas sekolah, periode, dan pembuat | Hanya PDF asesmen, tanpa nama pembuat. Ekspor juga belum dicatat | [01](01-PRD.md) 5.10 |
| Pengumuman menurut kategori, peran, atau kelas | Satu pengumuman untuk semua | [01](01-PRD.md) 5.6 |
| Lampiran pada modul ajar, jurnal, pesan, dan jawaban murid | Teks saja | [01](01-PRD.md) 5.3-5.8 |
| Pengaturan preferensi notifikasi | Belum ada | [01](01-PRD.md) 5.9 |
| Daftar tugas pribadi guru | Belum ada | [03](03-DATABASE.md) 4.4 |
| Portofolio murid dan refleksi orang tua | Belum ada | [06](06-ARSITEKTUR-SISTEM.md) bab II |
| Pemilih profil anak | Semua anak dalam satu halaman | [02](02-UI-UX.md) 7.4 |
| Huruf Plus Jakarta Sans, Inter, Nunito, Fredoka | Poppins | [02](02-UI-UX.md) 5.2 |

## Yang masih ditunggu dari sekolah

| Yang ditunggu | Dipakai untuk |
| --- | --- |
| Domain sekolah dan akun penyedia email (SMTP) | Pendaftaran, pemulihan sandi, dan fase wali/murid (D16, D18) |
| Skema penilaian resmi: bobot, predikat, bentuk rapor | Rapor dan perhitungan nilai. Sementara KKM 75 (D30) |
| Instrumen supervisi resmi | Mengganti tiga aspek yang dipakai sekarang (D30) |
| Daftar dokumen wajib guru per periode | Pengumpulan dokumen dengan tenggat (D30) |
| Aturan kehadiran: jam guru, status terlambat dan dispensasi, QR, lokasi | Status dan metode absensi |
| Guru PABP, PJOK, dan Bahasa Inggris | Penugasan mata pelajaran (D41) |
| Identitas resmi dan logo sekolah | Kop laporan dan ikon aplikasi (D22) |
| Konfirmasi arsip yang tidak boleh dihapus: buku induk, rapor, ijazah | Aturan retensi (D32) |
| Persetujuan teks Kebijakan Privasi | Syarat sebelum wali mendaftar (D27) |

## Catatan tentang berkas sumber

- PRD, UI/UX, Database, RBAC, dan SAD sama isinya dengan salinan di [references/](../references/README.md). Bedanya hanya kepala halaman, penomoran daftar, dan ejaan tiga nama guru di PRD bagian 4.2 yang sudah dibetulkan di repo pada 30 Desember.
- API Specification (cakupan informasi) dan Ringkasan/Master Prompt Stitch belum pernah ada di repo. Berkas `API_specifiqation.md` di `references/` berisi panduan lain.
- Nama guru dan kepala sekolah tidak disalin ke folder ini karena repo bersifat publik (D34). Contoh di dalamnya memakai "Data Contoh".
