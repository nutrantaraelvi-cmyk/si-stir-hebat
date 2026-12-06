# Checklist yang memerlukan akses pemilik

Checklist ini menyiapkan langkah yang perlu dilakukan langsung oleh pemilik/operator berwenang. Jangan menaruh password, OTP, token, publishable key, atau secret pada dokumen ini.

## GitHub

- [ ] **Ubah branch default ke `main`** (Settings → General → Default branch). Saat ini default-nya masih `ai/codex-foundation`, 42 commit di belakang `main` dan hanya memuat `verify.yml` lama. GitHub hanya menjalankan workflow terjadwal (`smoke` per jam, `drift` harian) dan hanya menampilkan tombol *Run workflow* (`release`, `drift`, `smoke`) dari branch default, sehingga ketiganya belum pernah terdaftar (dicek 6 Des 2026). PR #3 (`main` → `ai/codex-foundation`) tidak diperlukan lagi setelah default diganti.
- [ ] Setelah itu, jalankan sekali `drift` dan `smoke` dari tab Actions (jobdesk 7). `release` ditunda sampai workflow itu dipindah ke Cloudflare (D15).
- [x] Dependency graph aktif: `dependency-review` lulus pada PR #4 (6 Des 2026).

## Supabase Auth

- [ ] Atur Site URL ke domain produksi yang sudah dipilih.
- [ ] Tambahkan URL callback/redirect produksi dan lokal yang memang digunakan; hapus wildcard yang tidak diperlukan.
- [ ] Tinjau dan aktifkan perlindungan kata sandi bocor agar Security Advisor tidak lagi melaporkan baseline WARN.
- [ ] Konfigurasikan SMTP/domain email, verifikasi pengiriman dan reset kata sandi pada akun uji sintetis.
- [ ] Tetapkan administrator pertama lewat prosedur operator tepercaya; jangan mengubah peran akun melalui UI aplikasi.
- [ ] Jalankan UAT dengan akun uji untuk seluruh peran. UAT akun sekolah nyata tetap memerlukan jadwal, persetujuan, dan operator sekolah.

## CAPTCHA (Cloudflare Turnstile)

Kode sudah siap dan nonaktif selama site key kosong. Urutan wajib diikuti. Bila CAPTCHA dinyalakan di Supabase sebelum frontend membawa site key, semua login gagal.

- [ ] Buat widget Turnstile di dashboard Cloudflare (gratis) untuk domain produksi, plus `localhost` bila perlu uji lokal. Catat **site key** (publik) dan **secret key** (rahasia).
- [ ] Cloudflare Workers Builds: tambahkan build variable `VITE_TURNSTILE_SITE_KEY` = site key, lalu deploy ulang. Pastikan widget tampil di /login, /daftar, dan /lupa-kata-sandi.
- [ ] Baru setelah itu: Supabase Dashboard → Authentication → Attack Protection → aktifkan CAPTCHA, penyedia Turnstile, tempel **secret key** di sana (jangan di repo atau `VITE_*`).
- [ ] Uji login, daftar, dan lupa kata sandi dengan akun uji. Bila ada masalah, matikan CAPTCHA di Supabase terlebih dahulu, baru kosongkan site key.

## Migration hosted

- [ ] Perbaiki resolusi DNS/jaringan lokal untuk URL project Supabase di `.env.local`; `check:supabase` 21 November 2026 gagal `ENOTFOUND` sebelum mencapai Auth. URL terverifikasi cocok dengan project tersambung; jangan kirim key/kredensial. Ringkasan diagnostik aman: `docs/logs/check-supabase-diagnostic-2026-11-21.log`.

- [ ] Verifikasi 23 versi hosted terhadap daftar berkas lokal dan `docs/archive/MIGRATION_REVIEW_2026-11-20.md`.
- [ ] Pastikan backup dan uji restore ke lingkungan terisolasi berhasil.
- [ ] Selesaikan Security Advisor baseline (saat ini ada WARN perlindungan kata sandi bocor nonaktif) sebelum penerapan; jangan meminta agen melewati syarat Advisor bersih.
- [ ] Setelah tiap tahap, jalankan `npm run check:supabase` dan tinjau Security Advisor. Berhenti bila ada temuan baru/tidak bersih.
- [ ] Sebelum UAT modul baru, setujui dan terapkan migration yang masih tercatat belum hosted di `docs/archive/MIGRATION_REVIEW_2026-11-20.md` (notifikasi, laporan ketidakhadiran, 7 Kebiasaan, dokumen sekolah, absensi guru); catat versi yang diterapkan.
- [ ] Setelah migration diterapkan, jalankan baris UAT bagian 9 di `docs/UAT_CHECKLIST.md` dengan akun uji sintetis tiap peran; jangan memakai data siswa nyata.

## Cloudflare Workers (hosting baru, D15)

Proyek Worker `si-stir-hebat` sudah terhubung ke repo GitHub, tetapi build-nya gagal sampai langkah berikut selesai.

- [ ] Dashboard Cloudflare → Workers & Pages → `si-stir-hebat` → **Settings → Build**:
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy`
  - Non-production branch deploy command: `npx wrangler versions upload`
  - Root directory: kosong (root repo). Versi Node dibaca dari `.nvmrc` (24).
- [ ] Di bagian yang sama, **Build → Variables and secrets** (bukan variabel runtime Worker): `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`, dengan nilai yang sama seperti di Vercel. Hanya publishable key.
- [ ] Production branch: `main`. Sesudah PR digabung, buka URL `*.workers.dev` dan beri tahu agen URL-nya untuk smoke test.
- [ ] (Opsional) Custom domain: Worker → Settings → Domains & Routes.
- [ ] Setelah smoke lulus, agen memindahkan `site_url` dan redirect Auth Supabase ke URL Cloudflare, lalu Vercel dilepas.

## Vercel (dilepas setelah Cloudflare berjalan)

- [ ] Hubungkan repository dan branch produksi yang disetujui ke proyek Vercel.
- [ ] Atur `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` di Production/Preview yang sesuai. Gunakan hanya publishable key di variabel frontend.
- [ ] Jangan masukkan secret/service-role key ke variabel `VITE_*`, source, atau log.
- [ ] Setelah persetujuan rilis, operator dapat menjalankan deploy CLI interaktif. Simpan URL deployment dan bukti smoke publik/protected tanpa data nyata.

## Operasional

- [ ] Konfirmasi alur retensi sementara di `docs/PROSEDUR_RETENSI_OPERATOR.md` kepada pengelola sekolah.
- [ ] Tinjau backup/restore, kuota penyimpanan, dan retensi bucket privat.
- [ ] Tinjau dan jadwalkan revisi kebijakan sementara sesuai keputusan sekolah.
