# Checklist yang memerlukan akses pemilik

Checklist ini menyiapkan langkah yang perlu dilakukan langsung oleh pemilik/operator berwenang. Urutan launch ada di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md); dokumen ini memuat rincian per layanan. Jangan menaruh password, OTP, token, publishable key, atau secret pada dokumen ini.

## GitHub

- [ ] **Ubah branch default ke `main`** (Settings → General → Default branch). Saat ini default-nya masih `ai/codex-foundation`, 42 commit di belakang `main` dan hanya memuat `verify.yml` lama. GitHub hanya menjalankan workflow terjadwal (`smoke` per jam, `drift` harian) dan hanya menampilkan tombol *Run workflow* (`release`, `drift`, `smoke`) dari branch default, sehingga ketiganya belum pernah terdaftar (dicek 6 Des 2026). PR #3 (`main` → `ai/codex-foundation`) tidak diperlukan lagi setelah default diganti, jadi tutup saja (D34).
- [ ] Settings → Secrets and variables → Actions → **Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, dan `PRODUCTION_URL` (alamat situs). Selama kosong, `smoke` dilewati.
- [ ] Setelah itu, jalankan sekali `smoke` dari tab Actions. `drift` menunggu environment `production-readonly` ([CI_RUNBOOK.md](CI_RUNBOOK.md)) dan tidak menahan launch. `release` jangan dijalankan sampai dipindah ke Cloudflare (D15); rilis memakai gerbang D21.
- [x] Dependency graph aktif: `dependency-review` lulus pada PR #4 (6 Des 2026).

## Supabase Auth

- [ ] Atur Site URL ke domain produksi yang sudah dipilih.
- [ ] Tambahkan URL callback/redirect produksi dan lokal yang memang digunakan; hapus wildcard yang tidak diperlukan.
- [ ] Pastikan perlindungan kata sandi bocor dan MFA TOTP tetap aktif (tercatat aktif 6 Des 2026).
- [ ] Selama fase guru, matikan **Allow new users to sign up** (D19). Nyalakan lagi saat fase wali dimulai.
- [ ] Konfigurasikan SMTP/domain email, verifikasi pengiriman dan reset kata sandi pada akun uji sintetis.
- [ ] Tetapkan **dua** administrator lewat prosedur operator tepercaya di [AKTIVASI_DAN_RILIS.md](AKTIVASI_DAN_RILIS.md); aplikasi tidak bisa menetapkan peran ini. Administrator dan kepala sekolah mengaktifkan 2FA sebelum data sekolah diisi (D22, D24).
- [ ] Jalankan UAT dengan akun uji untuk seluruh peran. UAT akun sekolah nyata tetap memerlukan jadwal, persetujuan, dan operator sekolah.

## CAPTCHA (Cloudflare Turnstile)

Kode sudah siap dan nonaktif selama site key kosong. Urutan wajib diikuti. Bila CAPTCHA dinyalakan di Supabase sebelum frontend membawa site key, semua login gagal.

- [ ] Buat widget Turnstile di dashboard Cloudflare (gratis) untuk domain produksi, plus `localhost` bila perlu uji lokal. Catat **site key** (publik) dan **secret key** (rahasia).
- [ ] Cloudflare Workers Builds: tambahkan build variable `VITE_TURNSTILE_SITE_KEY` = site key, build ulang, lalu **Promote deployment** (setelah gerbang D21, build saja belum tayang). Pastikan widget tampil di /login, /daftar, dan /lupa-kata-sandi pada alamat produksi.
- [ ] Baru setelah itu: Supabase Dashboard → Authentication → Attack Protection → aktifkan CAPTCHA, penyedia Turnstile, tempel **secret key** di sana (jangan di repo atau `VITE_*`).
- [ ] Uji login, daftar, dan lupa kata sandi dengan akun uji. Bila ada masalah, matikan CAPTCHA di Supabase terlebih dahulu, baru kosongkan site key.

## Migration hosted

Berlaku untuk produksi `rsvoodhdxyrrprqogwop`. Daftar versi yang belum diterapkan ada di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) langkah 6.

- [ ] Project aktif lagi (**Resume project**) dan memakai paket Pro. Bila `check:supabase` gagal `ENOTFOUND`, project kemungkinan dijeda lagi.
- [ ] Database → Backups menampilkan backup terbaru sebelum setiap penerapan.
- [ ] Setujui penerapan secara tertulis di chat; agen menjalankan `npx supabase db push` dan mencatat versinya.
- [ ] Setelah penerapan, agen meninjau Security Advisor. Berhenti bila ada temuan baru.
- [ ] Uji restore dilakukan setelah UAT dan sebelum data asli masuk (D33), lalu tiap semester.
- [ ] Jalankan UAT di `docs/UAT_CHECKLIST.md` dengan akun uji sintetis tiap peran; jangan memakai data siswa nyata.

## Cloudflare Workers (hosting baru, D15)

Proyek Worker `si-stir-hebat` sudah terhubung ke repo GitHub, tetapi build-nya gagal sampai langkah berikut selesai.

- [ ] Dashboard Cloudflare → Workers & Pages → `si-stir-hebat` → **Settings → Build**:
  - Build command: `npm run build`
  - Deploy command: `npx wrangler deploy` **hanya untuk deploy pertama**. Worker yang belum pernah di-deploy menolak `versions upload`.
  - Preview command (dulu bernama *Non-production branch deploy command*): biarkan bawaannya.
  - Root directory: kosong (root repo). Versi Node dibaca dari `.nvmrc` (24).
- [ ] Di bagian yang sama, **Build → Variables and secrets** (bukan variabel runtime Worker): `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`, dari project produksi. Hanya publishable key.
- [ ] Production branch: `main`. Sesudah PR digabung, buka URL `*.workers.dev` dan beri tahu agen URL-nya untuk smoke test.
- [ ] **Gerbang rilis (D21):** sesudah deploy pertama berhasil, ganti Deploy command menjadi `npx wrangler versions upload`. Sejak itu merge hanya menyiapkan versi. Untuk menayangkannya, buka Worker → **Deployments** → **Promote deployment** setelah migration diterapkan.
- [ ] Untuk fase wali: custom domain di Worker → Settings → Domains & Routes → Add → Custom Domain. Zone domain harus aktif di akun Cloudflare yang sama (D16).
- [ ] Setelah smoke lulus, Site URL dan redirect Auth Supabase dipindah ke URL Cloudflare, lalu Vercel dilepas.

## Vercel (dilepas setelah Cloudflare berjalan)

Tidak ada langkah baru di Vercel untuk launch. Daftar di bawah hanya berlaku bila Cloudflare gagal dan situs harus kembali ke Vercel.

- [ ] Hubungkan repository dan branch produksi yang disetujui ke proyek Vercel.
- [ ] Atur `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` di Production/Preview yang sesuai. Gunakan hanya publishable key di variabel frontend.
- [ ] Jangan masukkan secret/service-role key ke variabel `VITE_*`, source, atau log.
- [ ] Setelah persetujuan rilis, operator dapat menjalankan deploy CLI interaktif. Simpan URL deployment dan bukti smoke publik/protected tanpa data nyata.

## Operasional

- [ ] Konfirmasi daftar arsip yang dikecualikan dari penghapusan (buku induk, rapor, ijazah) dan alur di `docs/PROSEDUR_RETENSI_OPERATOR.md` kepada pengelola sekolah (D32).
- [ ] Kumpulkan persetujuan tertulis orang tua sebelum data murid dimasukkan: [TEMPLAT_PERSETUJUAN_ORANG_TUA.md](TEMPLAT_PERSETUJUAN_ORANG_TUA.md) (D27).
- [ ] Sebelum 16 Januari 2027, tunjuk petugas pelindungan data pribadi sekolah dan konfirmasikan kewajiban PP 33/2026 ke Dinas Pendidikan (D27).
- [ ] Tinjau backup/restore, kuota penyimpanan, dan retensi bucket privat.
- [ ] Tinjau dan jadwalkan revisi kebijakan sementara sesuai keputusan sekolah.
