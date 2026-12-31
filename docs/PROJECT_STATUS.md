# Status SI STIR HEBAT

Satu-satunya sumber angka dan status terkini. Riwayat lengkap 10–25 November 2026 ada di [archive/PROJECT_STATUS_RIWAYAT_2026-11-10_sd_2026-11-25.md](archive/PROJECT_STATUS_RIWAYAT_2026-11-10_sd_2026-11-25.md). Perbarui bagian di bawah ini; jangan menambah entri bertanggal panjang. Rincian perubahan masuk ke [IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md).

Diperbarui: 31 Desember 2026 (WITA).

**Launch bertahap: guru 5 Januari 2027, wali menyusul (D19).** Urutan langkahnya ada di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md), keputusannya D16-D35 di [DECISIONS.md](DECISIONS.md).

- **PR 1** `ai/claude-unslop-dashboard` ke `main`: seluruh pekerjaan launch. **PR 2** `ai/claude-privasi-galat`, di atas PR 1: Kebijakan Privasi, persetujuan saat daftar, dan catatan galat; digabung setelah pemilik membaca teksnya.
- **Yang menahan fase guru:** pengaturan build Cloudflare, branch default GitHub, UAT lima peran, cadangan produksi pertama (belum ada), dan uji restore.
- **Yang hanya menahan fase wali:** domain, SMTP, PR 2, dan CAPTCHA Turnstile.
- Produksi berisi 66 migration, terakhir `20261226090000` (dicek 31 Desember), dan skemanya identik dengan repo. Yang menunggu, menurut nomornya:
  1. `20261227090000` (`ai/claude-privasi-galat`) dan `20261228090000` (`ai/claude-pengaturan-sekolah`)
  2. `20261230090000` sampai `20261230090300` (`ai/claude-penghambat-rilis`)
  3. `20261231090000` (`ai/claude-alur-peran-db`)
  4. `20261231100000` sampai `20261231100500` (`ai/claude-desain-sistem-db`)
- **Satukan dulu branch-branch itu, baru jalankan `supabase db push` dari branch gabungan.** `db push` menolak bila produksi sudah berisi migration yang berkasnya tidak ada di branch, atau bila ada berkas bernomor lebih kecil daripada migration terakhir di produksi. Bila `20261228090000` tetap menyusul sesudah launch (D38), beri nomor baru saat gilirannya.
- **Leaked password protection tidak aktif, dan itu mengikuti paket Free.** Security Advisor produksi 31 Desember melaporkannya kembali. Fitur ini hanya ada di paket Pro ([dokumentasi](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)), sedangkan D17 menetapkan Free, jadi WARN ini diterima. Yang masih bisa diatur di Free: panjang minimal dan jenis karakter kata sandi, serta 2FA. Sisanya 21 WARN 0029 yang disengaja.

## Verifikasi lokal terakhir

| Pemeriksaan | Hasil |
| --- | --- |
| Database disesuaikan dengan desain sistem (31 Desember, Claude) | Branch `ai/claude-desain-sistem-db` di atas `ai/claude-penghambat-rilis`. Node 24.23.0: **418/418** tes unit/database (dua bagian). Node 26: 76 migration dan 5 workflow OK, lint, tipe, build dan bundel OK. Playwright API tiruan untuk halaman yang berubah **64/64** di desktop dan ponsel. CI pada `000b5d2` hijau: `static`, `unit`, `build`, `db`, `e2e` desktop dan ponsel, serta Security. `Workers Builds` tetap gagal karena variabel build Cloudflare belum diisi. Belum diterapkan di produksi. |
| Izin skrip pembuatan akun (27 Desember, Claude) | Branch `ai/claude-arsitektur-auth` di atas `c00a456`, Node 26.13.0, langkah dijalankan terpisah: 66 migration dan workflow OK, lint, tipe, **374/374** tes unit/database, build dan bundel OK. Tes browser tidak dijalankan karena kode aplikasi tidak berubah. Belum diuji terhadap Supabase sungguhan. |
| Perbaikan celah digabung dengan branch launch `503afd6` (25 Desember, Claude) | Node 24.23.0, langkah dijalankan satu per satu: 65 migration dan 5 workflow OK, lint, tipe, build dan bundel OK, **369/369** tes unit/database di 56 berkas. Playwright API tiruan penuh, 606 tes di desktop dan ponsel: 605 lulus pada putaran pertama. Satu tes ponsel `deletion-requests` melewati batas 30 detik saat memori tersisa 250 MB; diulang 10/10 lulus, dan seluruh bagiannya 67/67 lulus. Belum diuji terhadap Supabase sungguhan. |
| Perbaikan celah hasil audit (25 Desember, Claude) | Branch `ai/claude-celah-keamanan`, Node 24.23.0, langkah `npm run check` dijalankan satu per satu karena memori mesin: 65 migration dan 5 workflow OK, lint, tipe, **360/360** tes unit/database di 54 berkas (tes PGlite dengan `--liftoff-only --wasm-num-compilation-tasks=1`), build dan pemeriksaan bundel OK. Playwright API tiruan penuh **602/602** di desktop dan ponsel. Tes browser baru gagal 22 dari 36 pada kode lama. Belum diuji terhadap Supabase sungguhan. |
| Branch launch pada `25ff093` (24 Desember, GitHub Actions, Node 24) | CI **hijau semua**: `static`, `unit`, `build`, `db` (Supabase lokal), e2e desktop dan ponsel, gerbang `verify`. Security hijau (gitleaks, CodeQL, npm audit). Pemeriksaan `Workers Builds` merah karena build variables Cloudflare belum diisi. Hasil commit sesudahnya tercatat di PR. |
| Batas kegagalan per halaman dan peta system design (24 Desember, Claude) | Branch `ai/claude-peta-system-design` di atas `fda0c59`, Node 26: lint berkas yang diubah, typecheck aplikasi dan node, migrasi (**60** berkas), dan workflow CI OK. Tes di luar empat berkas database: **203/208** pada satu putaran. Dari lima yang gagal, `data-changes` lulus 3/3 saat diulang sendiri; empat tes `security-audit` tetap berhenti dengan `Array buffer allocation failed` (memori mesin). Playwright `page-error-boundary.spec.ts` + `audit-session.spec.ts` **20/20** di desktop dan ponsel, API tiruan, terhadap bundel esbuild. **Belum lulus di sini** karena memori habis: `database`, `mfa-enforcement`, `school-configuration`, `hosted-drift-quarantine`, dan build produksi (1.906 modul tertransformasi, lalu berhenti). Belum dijalankan: suite browser penuh dan Node 24. Semuanya menunggu CI. |
| Pembacaan peran Modul Ajar (6 Desember, Codex) | Pada Node 24.22.3, `npm run check` lulus, termasuk validasi migrasi dan workflow, lint, tipe, **219/219** tes unit/database, dan build terisolasi. Playwright `app.spec.ts` dan `audit-responsive.spec.ts` terpilih lulus **24/24** di desktop dan ponsel dengan API tiruan. Versi awal gagal pada tes regresi karena membaca peran lagi saat berpindah halaman. |
| Pembacaan peran Materi dan Tugas Kelas (6 Desember, Codex) | Node 24.22.3: `npm run check` lulus, termasuk validasi migrasi dan workflow, lint, tipe, **210/210** tes unit/database, serta build terisolasi. Playwright `app.spec.ts` dan `audit-responsive.spec.ts` terpilih lulus **42/42** pada desktop dan ponsel dengan API tiruan dan Chromium headless. Tes regresi gagal pada versi awal karena satu permintaan peran tambahan setelah berpindah halaman. |
| Laporan wali tercatat Sakit/Izin (22 Desember, Claude) | Branch `ai/claude-laporan-wali-jenis`, Node 26: migrasi **57** berkas OK, lint, tipe, **221/221** tes unit/database, `build:isolated` sintetis OK. Playwright API tiruan `absence-reports.spec.ts` **14/14** dan `audit-responsive.spec.ts` terpilih **48/48**. Migrasi `20261222090000_guardian_absence_kind` belum diterapkan ke produksi. |
| Pipeline CI/CD tahap 1–5 (5 Desember, Claude) | Node 26: `npm run check` lulus (55 migration, `check-ci` 5 workflow, lint, tipe, **210/210** tes termasuk 6 tes aturan workflow dan 1 tes header bypass smoke, build terisolasi). Kode aplikasi tidak berubah, jadi suite browser tidak diulang. GitHub Actions commit `7530c51` (Node 24): CI **hijau semua**, yaitu `static`, `unit`, `build`, `db` (Supabase lokal: 55 migration, `db lint`, `profiles.sql` lulus), dan e2e desktop + ponsel, dengan gerbang `verify` lulus. Security juga hijau (gitleaks, CodeQL, npm audit). `release`, `drift`, `smoke`, dan Preview belum pernah berjalan karena menunggu penyiapan pemilik ([CI_RUNBOOK](CI_RUNBOOK.md)). |
| 2FA TOTP, gerbang sesi, dan audit Codex (5 Desember, Claude) | Node 26, API tiruan: `npm run check` lulus (55 migration, lint, tipe, **203/203** tes, build terisolasi), `npm run build` dengan konfigurasi sintetis lulus, suite browser penuh **506/506** lulus (16,6 menit, desktop + ponsel), termasuk tes baru perpanjangan token yang gagal bila perbaikan dibatalkan. CI Node 24 berjalan saat push. |
| Skenario UAT rekap absensi (5 Desember) | Panduan dan checklist memakai fixture sintetis yang sama untuk rentang 31/32 hari, status kosong, serta ekspor CSV/XLSX. Tes unit rekap 2/2 pada Node 26. UAT staging masih terbuka. |
| Galat filter rekap absensi (5 Desember) | Worktree `codex/si-stir-rekap-filter`, Node 26. `npm run check` lulus. Empat tes Playwright dengan API tiruan lulus di desktop dan ponsel, mencakup pembaruan filter setelah galat dan ekspor setelah pemuatan berhasil. |
| Akses langsung berdasarkan peran (4 Desember) | Panduan UAT mencatat pasangan rute untuk lima peran. Pada Node 26, Playwright rute penautan akun dan rekap akademik untuk kasus pembatasan terpilih lulus 12/12 dengan API tiruan. Matriks lima peran masih menunggu UAT staging. |
| Aktivasi akun untuk UAT (4 Desember) | Panduan dan checklist memuat skenario aktivasi sintetis. Playwright akun sekolah lulus 6/6 dengan API tiruan pada desktop dan ponsel, Node 26. Pelaksanaan pada staging menunggu akun uji. |
| Regresi status kosong pada rekap (4 Desember) | Worktree `codex/si-stir-rekap-unmarked`, Node 26. `npm run check` lulus, termasuk 199 tes dan build. Playwright dengan API tiruan lulus 2/2 pada desktop dan ponsel. |
| Prasyarat UAT staging (3 Desember) | Checklist mencatat target, revisi kandidat, baseline migrasi, dan kesiapan akun. Pemeriksaan migrasi lokal lulus. Target staging dan akun uji belum terverifikasi. |
| Regresi rekap absensi XLSX (3 Desember) | Worktree `codex/si-stir-rekap-xlsx`, Node 26. `npm run check` lulus. Playwright API tiruan **2/2** pada desktop dan ponsel memastikan ekspor CSV dan XLSX tidak tersedia ketika satu pembacaan rekap gagal. |
| Konsolidasi pemeriksaan peran Tautan akun (3 Desember) | Worktree `codex/si-stir-hebat-putaran-awal`, Node 26: `npm run check` lulus (199/199 tes pada basis worktree, lint, tipe dan build), 14/14 tes browser API tiruan desktop/ponsel. Perubahan tersimpan pada worktree lokal. |
| Persiapan UAT dan Kantor Agen (3 Desember) | Node 26: **203/203** tes unit/database dan smoke lokal, **32/32** tes browser API tiruan untuk akun sekolah, absensi guru, dan laporan wali pada desktop/ponsel. Panel menerima pembaruan dari tiga agen dan filter riwayat berfungsi. UAT akun sekolah masih menunggu kandidat staging dan akun uji. |
| Perbaikan penautan akun (1 Desember) | Migration 55 berkas OK, lint, typecheck, **199/199** tes unit/database, build terisolasi OK. Browser `app.spec.ts` + `school-accounts.spec.ts` **272/272**; suite penuh belum diulang |
| Pengajuan perubahan data murid (29 November) | Migration 53 berkas OK, lint, typecheck, **197/197** tes unit/database, build terisolasi EXIT 0 (langkah dijalankan satu per satu). Suite browser penuh **502/502 lulus** (16,9 menit, desktop + ponsel) |
| Halaman profil per peran (29 November) | Lint, typecheck, **193/193** tes unit/database, build terisolasi EXIT 0 (langkah `npm run check` dijalankan satu per satu karena `check` berantai kehabisan memori di mesin ini). Suite browser penuh **487/492**: 4 kegagalan `audit-session` karena mock ketat belum menjawab `teachers` (diperbaiki, berkas diulang 26/26 bersama `school-documents`), 1 `school-documents` wali ponsel flaky (lulus saat diulang) |
| `npm run check` | EXIT 0 (26 November, setelah persona ruang peran): lint, typecheck, **183/183** tes unit/database, build terisolasi |
| Suite browser penuh (desktop + ponsel, API tiruan) | **456/456 lulus** (9,2 menit, 26 November, mencakup notifikasi tahap 2 dan `useOwnRole` di 4 halaman) |
| Tes browser dashboard, personalisasi, dan persona ruang (26 November) | **94/94 lulus** (desktop + ponsel). Suite penuh belum dijalankan ulang setelah persona |
| Verifikasi akun dua langkah (26 November) | `npm run check` EXIT 0 sebelum persona ruang (179/179, 48 migration). Suite browser penuh **459/460**; satu timeout flaky `audit-responsive` guru `/kebiasaan` ponsel, lulus 3× saat diulang. `school-accounts.spec.ts` 4/4 |
| Tes browser notifikasi (26 November) | **6/6 lulus** (desktop + ponsel) |
| CSP di Chromium terhadap `vite preview` build sintetis | Tidak ada pelanggaran di beranda/login. Service worker terdaftar. Halaman login tetap terbuka saat dimuat ulang offline. |

Mesin ini memakai Node 26. `engines` dan CI memakai Node 24 (`.nvmrc`). Tes browser memakai API tiruan dan **bukan UAT akun sekolah**.

## Database

Rincian struktur: [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md).

- Lokal: **65 migration**, 58 tabel `public` (`node scripts/check-migrations.mjs`). Replay PGlite `tests/database.test.mjs` **82/82**; seluruh tes unit/database **369/369** di 56 berkas (25 Desember, branch `ai/claude-celah-keamanan` setelah digabung dengan branch launch, belum di `main`).
- **Produksi (`rsvoodhdxyrrprqogwop`)**, 6 Desember: **56 migration** sampai `20261206090000`. Project dijeda sejak sekitar 23 Desember dan belum bisa diperiksa ulang.
- Catatan 1 Desember: 55 migration sampai `20261201100000` sudah diterapkan (ke-54 dan ke-55 lewat `supabase db push --remote` atas persetujuan pemilik), Local = Remote. RLS aktif dan PK ada di ke-57 tabel; semua FK berindeks; `anon` tidak bisa EXECUTE RPC `public` mana pun.
- Ke-54 `20261201090000_schema_documentation_and_tidy` terverifikasi di produksi: 57/57 tabel berketerangan, 16 trigger `zz_touch_updated_at`, kebijakan `students.people_read` dan `habit_records.habits_update` sudah tergabung.
- Advisor 1 Desember. Security: 21 WARN 0029 (RPC SECURITY DEFINER dapat dipanggil `authenticated`; ke-21 `find_school_account` dari migration ke-55), disengaja dan didokumentasikan per fungsi; WARN leaked password protection tidak lagi muncul. Performance (setelah ke-54): WARN 0006 hilang; tersisa 121 INFO unused index (wajar, produksi belum berisi data).
- Produksi lama (`ysworvoaqqwppwcrnmqk`): 23 migration sampai `20261113074045`. Bukan target. Belum diputuskan apakah datanya dipindahkan atau project-nya diarsipkan. Langkah D12 ([runbook](RUNBOOK_STAGING_DAN_MIGRASI.md) bagian 5) hanya relevan bila data lama dipindahkan.

## Gate sebelum produksi (urut)

1. Aktifkan leaked password protection, lalu jalankan Security Advisor sampai bersih. **Selesai 6 Des 2026, leaked password protection tidak aktif lagi per 31 Desember karena paket Free (lihat atas):** Advisor keamanan produksi tidak lagi melaporkan leaked password protection; yang tersisa hanya 21 WARN 0029 yang disengaja dan masing-masing dijaga di badan fungsi ([daftar per fungsi](ARSITEKTUR_DATABASE.md)). Migrasi `20261206090000` (WITH CHECK eksplisit) sudah diterapkan; kueri katalog tidak menemukan policy UPDATE/ALL tanpa `WITH CHECK`.
2. Paket Pro dengan backup harian (D17), lalu **uji restore** setelah UAT dan sebelum data asli masuk (D33). **Terbuka.**
3. Staging: dilonggarkan selama produksi belum berisi data nyata (D20). Dibuat sebagai pekerjaan pertama sesudah launch ([backlog](BACKLOG_SETELAH_LAUNCH.md)), karena wajib lagi untuk setiap migration sesudah data nyata masuk.
4. UAT lima peran dengan akun Data Contoh ([PANDUAN_UAT.md](PANDUAN_UAT.md)), 31 Desember-2 Januari di produksi yang masih kosong. **Terbuka.**
5. Persetujuan tertulis pemilik untuk migration, lalu rilis lewat gerbang Cloudflare (D21) dan smoke. **Terbuka.**

Status 1 Desember (atas permintaan pemilik): **deploy Vercel sudah memakai project baru**. Variabel Production `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` di project Vercel `mario-4053/si-stir-hebat` diganti ke `rsvoodhdxyrrprqogwop`, lalu `vercel deploy --prod` dari commit `6466d72`; bundel live terverifikasi berisi ref baru. Auth project baru: Site URL `https://si-stir-hebat-blue.vercel.app` (sebelumnya `http://localhost:3000`) dan redirect `/login` serta `/kata-sandi` untuk domain Vercel dan server lokal (sebelumnya kosong), diterapkan dengan `supabase config push` dari config minimal sehingga pengaturan Auth lain tidak berubah. Gate 4 (UAT lima peran dengan akun nyata) masih terbuka.

Status 6 Desember: MFA TOTP **sudah aktif di produksi**. `supabase config diff` tidak menunjukkan perbedaan MFA antara repo dan produksi, dan `supabase/config.toml` (TOTP aktif) sudah di-commit (PR #2). Diff yang sama menunjukkan `site_url`, redirect, dan pengaturan email di `config.toml` masih nilai lokal, jadi berkas ini **tidak boleh** di-`config push` utuh. UAT 2FA dengan akun uji masih terbuka.

Status 25 November: atas keputusan pemilik, migration langsung diterapkan ke produksi baru `rsvoodhdxyrrprqogwop`. Gate 2–3 (backup, uji restore, staging) dilewati karena database-nya masih kosong. Gate 1, 4, dan 5 (Advisor, UAT lima peran, dan deploy Vercel yang memakai URL/anon key project baru) masih terbuka. Sebaiknya UAT dijalankan sebelum data sekolah asli dimasukkan. Agen AI tidak memegang kredensial database.

## Keputusan terbaru (24 Desember 2026)

D16-D35 di [DECISIONS.md](DECISIONS.md) menjawab 36 pertanyaan launch atas delegasi pemilik. Yang masih menunggu pemilik: nama domain, akun SMTP, nama administrator dan penguji UAT, identitas resmi serta logo sekolah, skema nilai resmi, instrumen supervisi, dan konfirmasi daftar arsip yang tidak boleh dihapus.

## Keputusan pemilik (25 November 2026)

Dicatat sebagai D9–D12 di [DECISIONS.md](DECISIONS.md):

- **D9:** pendaftaran mandiri diizinkan. Akun baru berstatus `pending` sampai email terverifikasi dan administrator menetapkan peran. Alur ini sudah ada di kode.
- **D10:** login memakai email, bukan NISN/NIP.
- **D11:** remote resmi `origin` = `nutrantaraelvi-cmyk/si-stir-hebat` (`remote.pushDefault` sudah diatur di repo lokal; remote lama `mariomagfii-sys` bernama `mariomagfii`, hanya arsip).
- **D12:** data drift: retensi memakai nilai lokal (komunikasi dan bukti supervisi 1 tahun ajaran); `deletion_requests` dipindahkan dengan `guardian` → `parent`. Langkah operator ada di runbook bagian 5.


## Fitur PRD: status ringkas

Sudah ada (lokal, tes API tiruan): autentikasi/profil, dashboard per peran, pengumuman, data master, absensi murid (manual, impor Excel, **antrean offline**), absensi guru dan koreksi, jurnal, tautan akun, portal dan laporan ketidakhadiran wali, modul ajar, supervisi empat tahap, materi/tugas/umpan balik, asesmen dan rekap (CSV/Excel/PDF), komunikasi guru–wali, notifikasi, 7 Kebiasaan, dokumen sekolah, **audit log**, **logout otomatis 30 menit**, **keluar dari semua perangkat**, **pencabutan sesi oleh admin**, dan **tombol WhatsApp sekolah**, **Pintasan saya**, **verifikasi akun dua langkah dengan lonceng pendaftar untuk admin**, **verifikasi dua langkah (2FA TOTP) dengan aplikasi autentikator**, dan **notifikasi otomatis** dari pengumuman, dokumen, modul ajar, supervisi, laporan wali (baru dan keputusan), pesan, materi/tugas, umpan balik tugas, koreksi absensi guru, dan usulan jadwal (personalisasi ruang guru/kepsek/orang tua/admin/murid, tersimpan per perangkat).

Ditambahkan 29 November (lokal, belum diterapkan ke produksi): jumlah notifikasi belum dibaca, notifikasi asesmen terbit, notifikasi 7 Kebiasaan (isi wali -> guru, validasi guru -> murid/wali), lampiran materi/tugas dan laporan wali (migration ke-49 s.d. ke-51 perlu `supabase db push` oleh pemilik), dan token CSS tunggal `src/styles/tokens.css`.

Ditambahkan 29 November (migration `20261129120000_student_data_change_requests.sql` sudah diterapkan ke produksi 29 November): **pengajuan perubahan data oleh murid** di `/perubahan-data`; admin meninjau, persetujuan nama langsung memperbarui registri.

Diperbaiki 1 Desember (migration ke-55 `20261201100000_admin_account_lookup.sql`, **sudah diterapkan** ke produksi 1 Desember): **penautan akun** di `/tautan-akun` sebelumnya selalu gagal di database nyata karena membaca profil akun lain yang ditolak RLS. Kini admin mencari akun lewat email (`find_school_account`), dan halaman Akun sekolah menawarkan tombol penautan setelah aktivasi. Deploy yang tercatat dari commit `6466d72` memuat perbaikan ini. Uji penautan dengan akun sekolah masih terbuka.

Ditambahkan 29 November (tanpa migration): **halaman profil per peran** di `/akun` (identitas guru + penugasan, kartu murid + kelas, ananda terverifikasi + ringkasan kehadiran, ringkasan sekolah untuk admin/kepsek).

Belum ada: integrasi Google Drive/Sheets dan WhatsApp Business API (perlu keputusan pemilik soal akun, kredensial, dan Edge Function penyimpan token).

Batasan mode offline: halaman absensi harus sudah dibuka saat masih online. Data daftar hadir tidak disimpan di perangkat; hanya perubahan yang belum terkirim yang disimpan.

## Utang teknis yang tersisa

- Sekitar 85 panggilan `supabase.from()` langsung di komponen. Lapisan `features/*/api` baru dipakai sebagian modul.
- `useOwnRole` (`src/components/auth/use-own-role.ts`) dipakai audit, pengumuman, jurnal, jadwal, dokumen sekolah, Modul Ajar, Materi Kelas, dan Tugas Kelas. Pembacaan peran yang masih terduplikasi antara lain di absensi murid/guru, asesmen, komunikasi, laporan wali, portal wali, tautan akun, data master, 7 Kebiasaan, dan supervisi. Catatan Antigravity P2 (M-01/MT-01): `useOwnRole` menyimpan peran per komponen, jadi kembali dari rute lain memicu satu permintaan `profiles` lagi. Ini belum perlu diperbaiki.
- Berkas CSS global masih bertumpuk (global, school-theme, features, theme-playful, motion-modern) ditambah Tailwind. Token sudah disatukan di `tokens.css` (29 November); penyatuan aturan selektor belum.
- Chunk PDF 790 kB dan font PDF 420 kB (dimuat hanya saat ekspor).
- Repo induk `D:\code` dan clone `si-stir-hebat-copilot`/`-qoder`/`github-release` masih ada di disk. Jangan dipakai (lihat [AI_COORDINATION.md](AI_COORDINATION.md)).
