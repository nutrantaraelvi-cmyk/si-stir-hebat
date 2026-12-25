# Keamanan dan identitas SI STIR HEBAT

Status: desain, 23 Desember 2026. Disusun dari kode, migrasi, konfigurasi, dan dokumen di repo pada branch `ai/claude-unslop-dashboard`.

Dokumen ini menjawab satu pertanyaan untuk setiap permintaan ke sistem: **siapa yang meminta, apa yang boleh ia lakukan, dan data mana yang boleh ia sentuh**. Prinsipnya satu kalimat: setiap permintaan harus punya identitas yang jelas, batas izin yang jelas, dan kebijakan akses yang ditegakkan di database, bukan hanya di layar.

Yang tidak diulang di sini:

- Matriks izin per peran dan per layanan: [RBAC_MATRIX.md](RBAC_MATRIX.md).
- Telaah RLS, grant kolom, dan fungsi `SECURITY DEFINER` per migrasi: [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
- Audit sisi aplikasi (XSS, formula injection, impor XLSX, mode demo): [AUDIT_KEAMANAN.md](AUDIT_KEAMANAN.md).
- Permukaan server dan hosting: [ARSITEKTUR_BACKEND.md](ARSITEKTUR_BACKEND.md).

Label status mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Dua temuan yang perlu dibaca pertama

### 1.1 Verifikasi dua langkah (TOTP) hanya ditegakkan di layar (**ditutup di kode, belum di hosted**)

> 24 Desember 2026: migration `20261224090000_require_mfa_when_enrolled` menegakkan 2FA lewat pre-request PostgREST dan policy restrictive, diuji di `tests/mfa-enforcement.test.mjs`. Celah di hosted baru tertutup setelah migration itu diterapkan. Uraian di bawah adalah kondisi sebelumnya.

Bukti:

- `src/features/two-factor/TwoFactorGate.tsx` menahan halaman terlindungi sampai kode TOTP dimasukkan. Komentarnya sendiri menyatakan: "Ini lapisan tampilan: data sekolah tetap dijaga RLS di database."
- Tidak ada satu pun migrasi yang memeriksa tingkat jaminan sesi (`aal`). Pencarian `aal` dan `auth.jwt()` di `supabase/migrations/` tidak menghasilkan apa pun.

Dampak: seseorang yang mengetahui kata sandi akun ber-2FA tetap mendapat JWT `aal1` setelah login. Dengan JWT itu ia dapat memanggil PostgREST langsung (tanpa SPA) dan membaca atau menulis semua yang diizinkan RLS untuk peran akun tersebut. Untuk akun administrator atau kepala sekolah, artinya 2FA tidak melindungi data sama sekali terhadap kata sandi yang bocor.

**Usulan** perbaikan (migrasi baru, perlu persetujuan pemilik sebelum diterapkan ke hosted):

```sql
-- Helper definer: peran authenticated tidak boleh membaca auth.mfa_factors langsung.
-- Akun tanpa faktor terverifikasi tetap lolos (aal1 cukup).
create function school_private.session_meets_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select auth.jwt() ->> 'aal') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;

-- Restrictive: berlaku DI ATAS semua policy permissive yang ada.
create policy require_aal2_when_enrolled on public.<tabel>
  as restrictive for all to authenticated
  using ((select school_private.session_meets_mfa()))
  with check ((select school_private.session_meets_mfa()));
```

Langkah yang disarankan:

1. Helper di atas di-`revoke` dari `public, anon` lalu `grant execute` ke `authenticated`, seperti helper `school_private` lain.
2. Pasang policy restrictive di semua tabel `public` dan `storage.objects`, lewat loop `do $$ ... execute format` dengan nama tabel konstan, seperti pola yang sudah dipakai di `20261110081258_school_master_data.sql`.
3. Tes PGlite: akun ber-faktor dengan klaim `aal1` ditolak, dengan `aal2` diterima; akun tanpa faktor tetap diterima dengan `aal1`.
4. Keputusan lanjutan (**Keputusan**): apakah 2FA diwajibkan untuk administrator dan kepala sekolah. Bila ya, kondisi `not exists` di atas diganti dengan pemeriksaan peran.

### 1.2 Header keamanan hilang saat pindah ke Cloudflare bila branch-nya belum digabung (**ditutup di branch launch**)

> 24 Desember 2026: `public/_headers`, `wrangler.jsonc`, dan tesnya sudah ada di branch `ai/claude-unslop-dashboard`. Selesai setelah PR launch digabung ke `main`.

Bukti:

- Di branch ini, CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, dan COOP hanya ada di `vercel.json`. `public/` hanya berisi `_redirects` dan `sw.js`.
- `public/_headers` (isi sama) dan `wrangler.jsonc` hanya ada di `origin/ai/claude-cloudflare`, yang belum digabung ke `origin/main`.

Dampak: deploy Cloudflare Workers dari `main` saat ini melayani SPA tanpa CSP dan tanpa HSTS. Karena token sesi Supabase disimpan di `localStorage` (lihat 2.2), CSP adalah pertahanan utama terhadap pencurian token lewat XSS.

**Usulan:** gabungkan `ai/claude-cloudflare` (termasuk `tests/security-headers.test.mjs` yang memastikan `_headers` sama dengan `vercel.json`) sebelum domain produksi dialihkan ke Cloudflare. Setelah pindah, periksa header live dengan `curl -I`.

## 2. Pemetaan 12 poin

| # | Poin | Status | Ringkasan |
| --- | --- | --- | --- |
| 1 | Autentikasi vs otorisasi | **Ada** | Supabase Auth mengurus identitas; PostgreSQL (RLS, grant, RPC) mengurus izin |
| 2 | Sesi, cookie, dan JWT | **Ada**, dengan catatan | JWT Supabase di `localStorage`, logout idle 30 menit, logout semua perangkat, cabut sesi oleh admin |
| 3 | OAuth 2.0 dan OpenID Connect | Tidak dipakai | Hanya email dan kata sandi; semua penyedia eksternal nonaktif |
| 4 | RBAC | **Ada** | Enam peran di `profiles.role`; kolom peran tidak bisa ditulis klien |
| 5 | ABAC | **Ada** | Atribut relasi: penugasan guru, pendaftaran kelas, tautan wali, status `is_active`, tahap dokumen |
| 6 | Otorisasi tingkat sumber daya | **Ada** | RLS pada semua tabel, policy Storage mengikuti baris induk |
| 7 | TLS dan mTLS | TLS **Ada**; mTLS tidak relevan | HTTPS di hosting dan Supabase; tidak ada komunikasi antarlayanan milik sendiri |
| 8 | Enkripsi saat disimpan dan dikirim | **Ada** (platform) | Dikelola Supabase dan hosting; tidak ada enkripsi tingkat kolom |
| 9 | Manajemen secret | **Ada** | Hanya publishable key di frontend; gitleaks, guard rilis, secret di GitHub/Supabase |
| 10 | Isolasi tenant dan least privilege | Satu tenant; least privilege **Ada** | Satu sekolah, tanpa `tenant_id`; grant minimum, `anon` tanpa akses |
| 11 | WAF dan perlindungan DDoS | **Celah** sebagian | Rate limit Auth ada; Turnstile siap tapi mati; tidak ada aturan WAF |
| 12 | 2FA (tambahan, terkait poin 1 dan 2) | Ditutup di kode, belum di hosted | Lihat 1.1 |

### 2.1 Autentikasi vs otorisasi (**Ada**)

Pemisahannya tegas:

| Lapisan | Pertanyaan | Di mana |
| --- | --- | --- |
| Autentikasi | "Siapa kamu?" | Supabase Auth (email + kata sandi, TOTP opsional). Menghasilkan JWT dengan `sub` = `auth.uid()` |
| Otorisasi | "Boleh apa?" | PostgreSQL: RLS, grant kolom, trigger, RPC `SECURITY DEFINER`. Peran dibaca dari `public.profiles`, bukan dari klaim JWT |
| Tampilan | "Menu apa yang terlihat?" | `ProtectedRoute` (`src/app/Auth.tsx`), ruang kerja per peran. Hanya kenyamanan, bukan batas keamanan |

Pendaftaran tidak pernah memberi akses. Akun baru selalu `pending` (`create_school_profile()`), lalu administrator mencocokkan identitas dengan data sekolah (`verify_school_account_identity`) dan baru setelah itu mengaktifkan peran (`assign_school_role`), keduanya di `20261126100000_account_two_step_verification.sql`. `requested_role` dari pendaftar hanya keterangan untuk admin.

Catatan istilah: "verifikasi akun dua langkah" pada migrasi itu adalah **proses aktivasi oleh admin**, bukan 2FA. 2FA (TOTP) adalah fitur Supabase Auth di `src/features/two-factor/` dan dibahas di 1.1.

### 2.2 Sesi, cookie, dan JWT (**Ada**, dengan catatan)

| Aspek | Keadaan | Bukti |
| --- | --- | --- |
| Penyimpanan token | `localStorage` (bawaan `supabase-js`), bukan cookie | `src/lib/supabase.ts` memakai `createClient` tanpa opsi penyimpanan |
| Masa berlaku access token | 3600 detik **di config lokal** | `supabase/config.toml` `jwt_expiry` |
| Rotasi refresh token | Aktif, jeda pakai ulang 10 detik **di config lokal** | `enable_refresh_token_rotation`, `refresh_token_reuse_interval` |
| Logout karena idle | 30 menit, peringatan 1 menit, satu penghitung untuk semua tab | `src/lib/session-security.ts`, `src/app/IdleSessionGuard.tsx` |
| Logout semua perangkat | `signOut({ scope: 'global' })` + audit `logout_all` | `src/app/Account.tsx` |
| Cabut sesi oleh admin | `admin_revoke_sessions(target)` menghapus refresh token + audit | `20261125090100_security_audit_and_sessions.sql` |
| Jejak audit | `security_audit_events`: login, logout, logout_all, sessions_revoked | migrasi yang sama |
| Batas sesi di server | `[auth.sessions]` `timebox`/`inactivity_timeout` dikomentari | `supabase/config.toml` |

Kenapa `localStorage`, bukan cookie `HttpOnly`: SPA statis tanpa server aplikasi tidak punya tempat untuk menukar token menjadi cookie. Konsekuensinya, XSS sama dengan pencurian sesi. Pertahanannya: tidak ada sink XSS di `src` ([AUDIT_KEAMANAN.md](AUDIT_KEAMANAN.md)), CSP ketat tanpa `unsafe-eval` dan tanpa skrip inline, serta access token yang berumur pendek. Karena tidak ada cookie sesi, CSRF tidak berlaku pada API: setiap permintaan membawa header `Authorization` secara eksplisit.

Catatan: `config.toml` berisi nilai lokal dan tidak didorong utuh ke produksi. Nilai `jwt_expiry`, rotasi, dan batas sesi di hosted **belum diverifikasi** dalam dokumen ini.

**Usulan:**

- Periksa nilai Auth hosted di Supabase Dashboard dan catat di [PROJECT_STATUS.md](PROJECT_STATUS.md).
- Logout idle saat ini hanya di klien: refresh token tetap berlaku sampai rotasi berikutnya. `inactivity_timeout` di sisi server (fitur paket Pro) menutup celah itu bila paketnya tersedia. Status: **Keputusan** pemilik karena terkait biaya.

### 2.3 OAuth 2.0 dan OpenID Connect (tidak dipakai)

Tidak ada `signInWithOAuth` atau `signInWithOtp` di `src`, dan semua `[auth.external.*]` di config bernilai `enabled = false`. Alasannya: warga sekolah (murid SD, wali) tidak seragam punya akun Google sekolah, dan aktivasi wajib lewat verifikasi admin. Login sosial tidak akan mempercepat proses itu.

Bila kelak sekolah memakai Google Workspace for Education, OIDC Google dapat ditambahkan tanpa mengubah otorisasi: akun tetap masuk sebagai `pending`. Status: **Keputusan**, belum ada kebutuhan.

### 2.4 RBAC (**Ada**)

Enam peran: `pending`, `administrator`, `principal`, `teacher`, `student`, `parent` (`20261110075255_profiles.sql`). Rincian izin per layanan ada di [RBAC_MATRIX.md](RBAC_MATRIX.md).

Kontrol yang menjaga RBAC tetap utuh:

- `profiles` hanya `grant update (full_name)`, jadi pengguna tidak dapat mengubah perannya sendiri.
- Peran hanya diubah lewat RPC admin (`assign_school_role`) yang mensyaratkan verifikasi identitas lebih dulu.
- Peran dibaca dari tabel di setiap policy, bukan dari klaim JWT. Mencabut atau mengganti peran berlaku pada permintaan berikutnya, tanpa menunggu token kedaluwarsa.
- Prinsip "admin bukan penyetuju akademik": persetujuan modul ajar, dokumen, supervisi, dan koreksi absensi guru ada di kepala sekolah.

### 2.5 ABAC (**Ada**)

Peran saja terlalu kasar: "guru" tidak berarti boleh melihat semua murid. Atribut yang dipakai bersama peran:

| Atribut | Contoh aturan | Bukti |
| --- | --- | --- |
| Penugasan guru aktif | Guru membaca murid hanya di kelas yang diampunya | `school_private.can_read_assigned_student` |
| Pendaftaran kelas aktif | Murid melihat materi dan tugas kelasnya saja | `can_read_class_material` |
| Tautan wali terverifikasi | Wali hanya melihat anak dengan `verified_at`/`verified_by` | `guardian_attendance()`, `can_read_guardian_absence` |
| `is_active` | Guru, murid, kelas, dan penugasan nonaktif tidak memberi akses | Join `is_active` di setiap helper |
| Tahap dan publikasi | Nilai dan umpan balik terlihat murid setelah terbit; draf hanya penulis | `can_read_student_feedback`, `security_foundation` |
| Kepemilikan | Lampiran hanya pemilik atau pihak berwenang | `attachment_owner_id` |

Contoh konkret, `can_read_assigned_student` (`20261110084348_class_enrollments_assignments.sql:121`): pemanggil harus berperan `teacher`, punya baris `teachers` aktif, penugasan aktif di kelas aktif, dan murid target terdaftar aktif di kelas itu. Kelima atribut harus benar sekaligus.

### 2.6 Otorisasi tingkat sumber daya (**Ada**)

- Semua tabel `public` memakai RLS. Grant ke `anon` dan `public` nol ([SECURITY_REVIEW.md](SECURITY_REVIEW.md) bagian 3).
- Semua fungsi `SECURITY DEFINER` memakai `search_path=''` dan mengambil identitas dari `auth.uid()`, tidak pernah dari parameter.
- Update memakai `WITH CHECK` eksplisit (`20261206090000_explicit_update_with_check.sql`), jadi baris tidak bisa "dipindahkan" keluar dari cakupan pengguna.
- Tiga bucket Storage privat (`supervision-evidence`, `school-documents`, `class-material-files`) dengan batas ukuran dan MIME di server. Policy membaca baris induk sehingga izin berkas mengikuti izin datanya.

**Celah** yang tersisa: perilaku policy Storage hanya dibuktikan di PGlite, belum dengan akun nyata di hosted (K4 di SECURITY_REVIEW). Jadwalkan pada UAT lima peran.

### 2.7 TLS dan mTLS

- **TLS (Ada):** Supabase hanya menerima HTTPS/WSS. Hosting (Vercel sekarang, Cloudflare nanti) melayani HTTPS. HSTS dua tahun + `upgrade-insecure-requests` di CSP (dengan catatan 1.2 untuk Cloudflare).
- **mTLS (tidak relevan):** mTLS mengautentikasi layanan ke layanan. SI STIR HEBAT tidak punya backend sendiri; browser langsung ke Supabase ([SYSTEM_DESIGN_FUNDAMENTALS.md](SYSTEM_DESIGN_FUNDAMENTALS.md)). Bila kelak ada Edge Function yang memanggil pihak ketiga (B2 di ARSITEKTUR_BACKEND), autentikasinya memakai secret atau tanda tangan webhook, bukan mTLS.

### 2.8 Enkripsi saat disimpan dan dikirim (**Ada**, dikelola platform)

- Saat dikirim: TLS seperti 2.7.
- Saat disimpan: disk database, backup, dan Storage dienkripsi oleh Supabase. Tidak ada `pgsodium`, Vault, atau `pgcrypto` di migrasi, jadi tidak ada enkripsi tingkat kolom.
- Kata sandi tidak pernah disentuh aplikasi: hashing dilakukan Supabase Auth.

Data paling sensitif di sistem ini adalah data anak (nama, absensi, nilai, laporan ketidakhadiran wali). Perlindungannya bertumpu pada RLS, bukan enkripsi kolom, karena enkripsi kolom tidak melindungi dari pengguna sah yang izinnya terlalu luas. Status: tidak perlu enkripsi kolom saat ini. Bila kelak menyimpan NIK atau data kesehatan, pertimbangkan Vault (**Keputusan**). Retensi diatur di [DRAFT_RETENSI_DATA_ANAK.md](DRAFT_RETENSI_DATA_ANAK.md).

### 2.9 Manajemen secret (**Ada**)

| Kontrol | Bukti |
| --- | --- |
| Frontend hanya menerima publishable key | `src/lib/config.ts` menolak `sb_secret_` dan JWT non-`anon` |
| Build gagal tanpa konfigurasi produksi yang valid | `prebuild` menjalankan `scripts/guard-env.mjs`; `build:isolated` di `ci.yml` mengaudit bundel dari akun demo |
| Pemindaian secret di riwayat git | `gitleaks` di `.github/workflows/security.yml` (setiap push + mingguan) |
| Guard paket rilis | `scripts/prepare-release.mjs` menolak `.env*`, `sb_secret_`, token GitHub, private key |
| Secret CI | `VERCEL_TOKEN` dkk. di GitHub Secrets, bukan di repo |
| Secret Turnstile | Hanya di Supabase Dashboard; site key publik di `VITE_TURNSTILE_SITE_KEY` |
| Ketergantungan | Dependabot, `dependency-review` (gagal pada severity tinggi), CodeQL |

Agen AI tidak memegang kredensial database; `.env.local` tidak pernah dicetak.

### 2.10 Isolasi tenant dan least privilege

- **Tenant:** sistem ini dibuat untuk satu sekolah (SDN 03 Wonosari). Tidak ada kolom `tenant_id` dan tidak ada isolasi antarsekolah. Itu benar untuk lingkup sekarang. Bila suatu hari dipakai banyak sekolah, opsinya: satu project Supabase per sekolah (isolasi paling kuat, paling sederhana) atau `school_id` di setiap tabel + RLS. Status: **Keputusan**, belum ada kebutuhan. Saran: satu project per sekolah.
- **Least privilege (Ada):**
  - `anon` tidak punya grant apa pun.
  - `authenticated` hanya mendapat kolom yang perlu (grant kolom, bukan tabel penuh).
  - Fungsi internal ada di skema `school_private` dan di-`revoke` dari `public, anon, authenticated` sebelum diberi `execute` seperlunya.
  - 21 WARN Advisor 0029 (RPC `SECURITY DEFINER` dapat dipanggil `authenticated`) disengaja dan didokumentasikan per fungsi ([PROJECT_STATUS.md](PROJECT_STATUS.md)).
  - Akun `pending` tidak melihat data sekolah apa pun.

### 2.11 WAF dan perlindungan DDoS (**Celah** sebagian)

| Lapisan | Keadaan |
| --- | --- |
| Batas laju Auth di server | **Ada** di config lokal: 30 login/daftar per 5 menit per IP, 150 refresh token per 5 menit |
| Batas percobaan login di browser | **Ada**, lapisan UX: kunci 30 detik setelah 5 gagal, berlipat sampai 15 menit (`src/lib/login-throttle.ts`) |
| CAPTCHA | Kode Turnstile siap, **mati** selama `VITE_TURNSTILE_SITE_KEY` kosong |
| Perlindungan kata sandi bocor | Advisor 1 Desember tidak lagi melaporkan WARN, tetapi [CHECKLIST_PEMILIK.md](CHECKLIST_PEMILIK.md) masih belum dicentang. Perlu konfirmasi pemilik |
| DDoS lapisan jaringan | Ditanggung penyedia (Vercel/Cloudflare dan Supabase). Tidak ada konfigurasi di repo |
| Aturan WAF | **Celah**: tidak ada aturan WAF atau rate limit untuk PostgREST di repo |

**Usulan**, urut dari termurah:

1. Nyalakan Turnstile sesuai urutan di CHECKLIST_PEMILIK: site key di build lebih dulu, baru CAPTCHA di Supabase.
2. Konfirmasi status perlindungan kata sandi bocor dan centang checklist-nya.
3. Setelah pindah ke Cloudflare, aktifkan aturan rate limiting gratis untuk jalur `/login`, `/daftar`, dan `/lupa-kata-sandi` di domain aplikasi. API Supabase berada di domain lain, jadi batasnya tetap dari Supabase.

## 3. Rencana bertahap

| Tahap | Isi | Butuh pemilik? |
| --- | --- | --- |
| 1 | Gabungkan `ai/claude-cloudflare` (header) sebelum domain dialihkan | Ya, merge ke `main` |
| 2 | Nyalakan Turnstile; konfirmasi perlindungan kata sandi bocor | Ya, akun Cloudflare dan Supabase |
| 3 | Migrasi `require_aal2_when_enrolled` + tes PGlite (1.1) | Kode oleh agen; penerapan hosted oleh pemilik |
| 4 | Putuskan 2FA wajib untuk administrator dan kepala sekolah | Ya |
| 5 | Verifikasi nilai Auth hosted (jwt_expiry, rotasi, batas sesi) dan catat | Ya, akses Dashboard |
| 6 | UAT Storage dengan akun nyata lima peran (K4) | Ya |

## 4. Ukuran keberhasilan

- Token `aal1` milik akun ber-2FA ditolak oleh PostgREST (tes PGlite dan satu uji manual di hosted).
- `curl -I` ke domain produksi Cloudflare menampilkan CSP dan HSTS yang sama dengan `vercel.json`.
- Security Advisor tanpa WARN selain 0029 yang terdokumentasi.
- Login, daftar, dan lupa kata sandi meminta Turnstile.

## 5. Batas dokumen

- Tidak menyentuh Supabase hosted, Auth, Storage, atau secret. Nilai Auth yang dikutip berasal dari config lokal.
- Tidak menguji 2FA, Storage, atau header live dengan akun atau domain nyata.
- Tidak ada klaim bahwa sistem "aman"; yang ada hanyalah bukti untuk setiap baris di atas.
