# System Architecture Document SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: [SAD v1.0](../references/kerangka_app.md). Arti status ada di [README](README.md#cara-membaca-status).

## Yang berubah dari SAD v1.0

| Bab | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| IV | Vercel | Cloudflare Workers | D15 |
| IV | Edge Functions bila perlu | RPC dan trigger PostgreSQL | Kode |
| V 5.7 | Murid mengisi 7 Kebiasaan | Wali mengisi, guru memvalidasi, murid membaca | D6 |
| V 5.3 | Portofolio murid | Belum ada | Belum diputuskan |
| VI | `roles`, `user_roles`, `supervision_*`, `backup_logs` | Lihat [03-DATABASE.md](03-DATABASE.md) | |
| VIII | Google Workspace dan WhatsApp API | Google Drive dan WhatsApp API tidak dikerjakan | D31 no. 32 |
| X | Backup otomatis harian dan mingguan | `pg_dump` yang dijalankan sendiri | D17 |
| XII | Tiga lingkungan | Staging belum dibuat, dilonggarkan sampai data nyata masuk | D20 |

# Bab I. Pendahuluan

Latar belakang dan tujuan tidak berubah. Istilah tambahan:

| Istilah | Arti |
| --- | --- |
| RPC | Fungsi PostgreSQL yang dipanggil aplikasi |
| Migration | Berkas SQL bernomor waktu yang mengubah skema |
| PWA | Aplikasi web yang bisa dipasang di layar utama |
| TOTP | Kode enam angka dari aplikasi autentikator |
| Fase guru | Tahap pertama, mulai 5 Januari 2027, tanpa wali dan murid |

# Bab II. Gambaran umum sistem

## 2.1 Identitas dan tujuan

Aplikasi sekolah untuk satu sekolah, SDN 03 Wonosari. Delapan tujuan SAD v1.0 tetap.

## 2.2 Pengguna

Lima peran. Kewenangannya di [04-RBAC.md](04-RBAC.md).

## 2.3 Ruang

SAD v1.0 menyebut empat ruang. Aplikasi menambahkan ruang administrator, sehingga menjadi lima. Ruang bukan aplikasi terpisah. Satu aplikasi menampilkan menu dan dashboard sesuai peran.

| Isi ruang di SAD | Status |
| --- | --- |
| Kepala sekolah: pemantauan, supervisi, verifikasi, laporan | Ada, laporan per modul |
| Guru: perangkat, absensi, asesmen, jurnal, hasil supervisi | Ada |
| Murid: pembelajaran, tugas, 7 Kebiasaan | Ada |
| Murid: portofolio, pencapaian | Belum ada |
| Orang tua: laporan ketidakhadiran, riwayat, informasi anak, pengumuman | Ada |
| Orang tua: refleksi | Belum ada |

# Bab III. Prinsip dan pendekatan

Delapan prinsip SAD v1.0 tetap. Pendekatannya satu aplikasi web modular di atas Supabase, tanpa server aplikasi sendiri. Kode dibagi per fitur di `src/features/`.

# Bab IV. Arsitektur teknologi

## 4.1 Teknologi utama

| Komponen | Teknologi |
| --- | --- |
| Antarmuka | React 19, TypeScript 5.8 |
| Build | Vite 6 |
| Navigasi | React Router 7 |
| Gaya | CSS global dan token, ditambah Tailwind CSS v4 |
| Layanan data | Supabase: PostgreSQL, Auth, Storage, PostgREST |
| Hosting | Cloudflare Workers dengan aset statis |
| Kode dan CI | GitHub dan GitHub Actions, Node 24 |

Next.js dilarang (D4). Tailwind tidak diwajibkan, tetapi sudah terpasang dan dipakai.

## 4.2 Frontend

Delapan tanggung jawab SAD v1.0 tetap. Halaman dimuat per rute agar ringan. Struktur foldernya di [ARSITEKTUR_APLIKASI.md](../ARSITEKTUR_APLIKASI.md).

## 4.3 Backend

| Tanggung jawab SAD | Dijalankan oleh |
| --- | --- |
| Identitas | Supabase Auth |
| Hak akses | RLS dan izin kolom |
| Operasi data | PostgREST |
| Proses bisnis | RPC dan trigger |
| Integrasi eksternal | Tidak ada |
| Pencatatan aktivitas | Tabel peristiwa, `security_audit_events` |

Rinciannya di [ARSITEKTUR_BACKEND.md](../ARSITEKTUR_BACKEND.md).

## 4.4 Database

PostgreSQL dengan RLS di semua tabel `public`. Lihat [03-DATABASE.md](03-DATABASE.md).

```mermaid
flowchart TB
  U[Ponsel atau komputer] --> W[Cloudflare Workers: berkas aplikasi]
  U --> S
  subgraph S[Supabase]
    AU[Auth] --- PG[(PostgreSQL + RLS)]
    PR[PostgREST dan RPC] --- PG
    ST[Storage privat] --- PG
  end
  GH[GitHub Actions] -->|periksa kode| W
```

# Bab V. Arsitektur aplikasi dan modul

| Modul SAD | Folder | Status | Keterangan |
| --- | --- | --- | --- |
| 5.1 Autentikasi dan pengguna | `src/app`, `src/components/auth`, `src/features/two-factor`, `src/features/school` | Ada | |
| 5.2 Dashboard | `src/app/dashboard` | Ada | |
| 5.3 Akademik | `src/features/school`, `academic`, `learning`, `journals`, `schedule` | Ada | Portofolio belum ada |
| 5.4 Absensi | `src/features/attendance`, `guardian`, `parents` | Ada | Dispensasi tidak ada |
| 5.5 Supervisi | `src/features/supervision` | Berubah | Tanpa langkah verifikasi terpisah, kepala sekolah menerbitkan langsung |
| 5.6 Dokumen | `src/features/school-documents` | Ada | Versi dan keputusan tersimpan |
| 5.7 Tujuh Kebiasaan | `src/features/student-habits` | Berubah | Wali yang mengisi |
| 5.8 Notifikasi dan komunikasi | `src/features/notifications`, `komunikasi` | Ada | Hanya di aplikasi |
| (tambahan) | `src/features/audit`, `data-changes`, `deletion-requests` | Ada | |

# Bab VI. Database dan pengelolaan data

| Domain SAD | Padanan sekarang |
| --- | --- |
| A. Identity | `profiles`, `teachers`, `students`, `parent_student_relationships` |
| B. Academic | `academic_years`, `semesters`, `school_classes`, `class_enrollments`, `subjects`, `teacher_assignments`, `class_materials`, `assessments`, `assessment_results` |
| C. Attendance | `attendance_sessions`, `attendance_records`, `attendance_changes`, `attendance_imports`, dan tabel absensi guru |
| D. Supervision | `academic_supervisions`, `academic_supervision_events` |
| E. Document | `school_documents`, `document_categories`, `document_versions`, `document_reviews` |
| F. System | `notifications`, view `audit_log`, `retention_policies`, `deletion_requests` |

Tujuh ketentuan integritas SAD v1.0 diterapkan.

# Bab VII. Autentikasi dan otorisasi

| Hal | Sekarang |
| --- | --- |
| Masuk | Email dan kata sandi (D10) |
| Verifikasi dua langkah | TOTP. Database menolak sesi yang belum memasukkan kode bila akun sudah mendaftarkannya. Wajib bagi admin dan kepala sekolah lewat checklist (D24) |
| Sesi | Berakhir setelah 30 menit tidak aktif, bisa dicabut admin |
| Akun baru | `pending` sampai admin memeriksa identitas dan menetapkan peran (D9) |
| Pemulihan | Tautan email, perlu SMTP (D18) |

Rinciannya di [ARSITEKTUR_AUTH.md](../ARSITEKTUR_AUTH.md).

# Bab VIII. Penyimpanan dan integrasi

| Hal | Status | Keterangan |
| --- | --- | --- |
| 8.1 Berkas privat | Ada | Empat bucket, URL sementara. Lihat [ARSITEKTUR_PENYIMPANAN_DATA.md](../ARSITEKTUR_PENYIMPANAN_DATA.md) |
| 8.2 Impor absensi | Ada | XLSX dengan pratinjau |
| 8.2 Impor murid dan guru | Belum ada | |
| 8.2 Ekspor kehadiran dan nilai | Ada | |
| 8.3 Google Drive | Tidak dikerjakan | D31 no. 32 |
| 8.3 Google Sheets | Belum ada | Tidak dijadwalkan |
| 8.4 WhatsApp click-to-chat | Ada | Nomor diisi admin di Data sekolah |
| 8.4 WhatsApp Business API | Tidak dikerjakan | D31 no. 32 |

# Bab IX. Keamanan dan perlindungan data

Sepuluh mekanisme SAD v1.0 tetap. Tambahannya: header keamanan di `public/_headers`, pemindaian CodeQL dan dependensi di CI, serta pembatasan data yang dikumpulkan. Registri murid hanya menyimpan kode (boleh NISN), nama, dan status.

Kebijakan Privasi dan persetujuan wali (D27) serta catatan galat aplikasi (D28) **Belum ada** di branch ini. Keduanya masuk PR 2 dan menjadi syarat fase wali.

# Bab X. Backup dan pemulihan

## 10.1 Strategi

| Hal | Ketentuan |
| --- | --- |
| Database | `pg_dump` 17, dijalankan pemilik (D17) |
| Berkas Storage | Dicadangkan terpisah |
| Target | Kehilangan paling banyak 24 jam, pulih dalam 4 jam (D33) |
| Keterbatasan paket Free | Tidak ada backup otomatis, dan project yang sepi sekitar tujuh hari dijeda |

Target 24 jam hanya tercapai bila backup benar-benar dibuat setiap hari. Di [GO_LIVE](../GO_LIVE_2027-01.md) per 30 Desember, backup pertama produksi dan uji pulihnya belum dicentang, padahal data dasar sekolah sudah masuk.

## 10.2 Pemulihan

Delapan langkah SAD v1.0 tetap dipakai. Prosedurnya di [OBSERVABILITAS_PEMULIHAN_BIAYA.md](../OBSERVABILITAS_PEMULIHAN_BIAYA.md).

# Bab XI. Performa dan offline

| Hal | Status | Keterangan |
| --- | --- | --- |
| Muat per rute, pembagian per halaman, indeks | Ada | |
| Cache berkas aplikasi | Ada | Service worker |
| Cache data sekolah | Belum ada | Rancangannya di [ARSITEKTUR_API.md](../ARSITEKTUR_API.md). Data anak tidak boleh tertinggal di perangkat bersama |
| Antrean offline | Ada | Hanya absensi siswa, dengan penanda dan penanganan konflik |
| Draf offline untuk modul lain | Belum ada | |

# Bab XII. Deployment dan infrastruktur

| Lingkungan | Keadaan |
| --- | --- |
| Pengembangan | Lokal. Tes memakai API tiruan dan PGlite |
| Staging | Belum ada. Kelonggaran D20 berakhir begitu baris guru, murid, atau wali nyata pertama masuk produksi. Sejak itu setiap migration wajib lolos staging |
| Produksi | Cloudflare Workers dan satu project Supabase (D13) |

Per 30 Desember data guru belum diisi di produksi, jadi kelonggaran itu masih berlaku. Mengisi data guru untuk fase 5 Januari mengakhirinya, sehingga project staging perlu siap sebelum migration berikutnya, termasuk milik PR 2.

Urutan rilis (D21): merge, CI hijau, backup, migration, unggah versi, lalu versi itu dinaikkan manual di Cloudflare dan diuji asap. Bila gagal, versi sebelumnya dinaikkan kembali. Migration dibuat agar versi aplikasi lama tetap berjalan.

Branch, PR, dan CI wajib. Rinciannya di [ARSITEKTUR_CICD.md](../ARSITEKTUR_CICD.md) dan [ARSITEKTUR_INFRA_DEPLOYMENT.md](../ARSITEKTUR_INFRA_DEPLOYMENT.md).

# Bab XIII. Kebutuhan nonfungsional

| Kebutuhan | Cara diperiksa |
| --- | --- |
| Availability | Uji asap terjadwal di `.github/workflows/smoke.yml` |
| Performance | Belum diukur dengan jaringan sekolah |
| Security | Tes hak akses, Security Advisor, CodeQL |
| Compatibility | Tes browser otomatis, browser lain lewat UAT |
| Responsiveness | Tes pada lebar 390 dan 1280 px |
| Maintainability | Lint, pemeriksaan tipe, dokumentasi per keputusan |
| Reliability | Uji pulih backup |
| Scalability | Satu sekolah, daftar dibagi per halaman |
| Usability | UAT per peran |
| Data integrity | Constraint, `revision`, `request_id` |

# Bab XIV. Risiko dan mitigasi

| Risiko SAD | Mitigasi sekarang | Sisa risiko |
| --- | --- | --- |
| Kebocoran data | RLS, bucket privat, audit | Hosted harus diuji ulang setelah setiap migration |
| Salah hak akses | Tes per peran | Matriks belum disahkan sekolah |
| Absensi ganda | Kunci unik dan `request_id` | |
| Impor Excel gagal | Validasi dan pratinjau | |
| Koneksi tidak stabil | Antrean absensi | Modul lain butuh koneksi |
| Kehilangan data | Backup sendiri | Bergantung pada kedisiplinan menjalankan backup |
| Salah terbit supervisi | Konfirmasi sebelum terbit | Hasil yang sudah terbit tidak bisa ditarik |
| Gangguan rilis | Kenaikan versi manual dan pengembalian versi | Staging belum ada |

# Bab XV. Tahapan implementasi

| Fase SAD | Status |
| --- | --- |
| 1. Foundation | Ada |
| 2. Core school management | Ada |
| 3. Academic management | Ada, kecuali portofolio murid dan refleksi orang tua |
| 4. Supervision and administration | Ada, instrumen resmi menunggu sekolah |
| 5. External integrations | Excel, tautan WhatsApp, dan notifikasi aplikasi saja |
| 6. Quality assurance | Berjalan, UAT oleh pengguna sekolah (D40) |
| 7. Production deployment | Fase guru mulai 5 Januari 2027 (D37) |

# Bab XVI. Kesimpulan

Fondasi SAD v1.0 terpakai: React, Vite, TypeScript, dan Supabase dengan data terpusat. Perubahan terbesarnya, aturan bisnis berada di database, bukan di server aplikasi. Setiap fitur baru dimulai dari migration dan tes hak akses, baru layarnya.
