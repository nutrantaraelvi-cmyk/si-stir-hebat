# Arsitektur autentikasi dan siklus hidup akun

Status: desain, 26 Desember 2026. Disusun dari kode dan migration di branch `ai/claude-unslop-dashboard` (`c00a456`). Belum ada migration, kode aplikasi, atau pengaturan hosted yang diubah oleh dokumen ini.

Dokumen ini menjelaskan bagaimana sebuah akun lahir, masuk, dibatasi, dipulihkan, dan dihentikan, serta komponen mana yang menegakkan setiap aturannya.

Yang tidak diulang di sini: pemetaan kontrol keamanan ada di [KEAMANAN_IDENTITAS.md](KEAMANAN_IDENTITAS.md), izin per peran di [RBAC_MATRIX.md](RBAC_MATRIX.md), dan telaah RLS per migration di [SECURITY_REVIEW.md](SECURITY_REVIEW.md).

Label mengikuti [desain-sistem/README.md](desain-sistem/README.md): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Ringkasan

Fondasinya sudah benar dan dipertahankan: Supabase Auth menjawab "siapa", PostgreSQL menjawab "boleh apa", dan layar hanya menampilkan hasilnya. Yang belum lengkap adalah **siklus hidup akun setelah aktif**.

| # | Temuan | Dampak | Kapan |
| --- | --- | --- | --- |
| 1 | **Gerbang 2FA ikut menolak `service_role`** (bagian 2) | `npm run akun:buat` gagal total, termasuk `--sandi-baru`. Akun guru tidak bisa dibuat | **Sebelum 5 Januari** |
| 2 | Sesi yang dicabut masih bisa membaca data sampai access token habis | Sampai 1 jam setelah administrator menekan "Cabut sesi" | Sesudah launch |
| 3 | Tidak ada cara menonaktifkan akun | Guru yang pindah tetap bisa masuk | Sesudah launch |
| 4 | Kata sandi awal dari CSV tidak wajib diganti | Pembuat CSV tetap tahu kata sandi pengguna | Sesudah launch |
| 5 | 2FA administrator dan kepala sekolah hanya dijaga checklist (D24) | Akun paling berkuasa bisa berjalan tanpa 2FA | Sesudah keduanya mendaftar |
| 6 | Reset 2FA hanya lewat dashboard Supabase (A-07) | Bergantung pada satu operator | Sesudah launch |

Temuan 2 sampai 5 ditutup oleh satu mekanisme: **gerbang sesi tunggal** di database (bagian 5).

## 2. Penghalang launch: `service_role` ditolak gerbang 2FA (**Celah**)

Migration `20261224090000` mendaftarkan `school_gate.check_request()` sebagai pre-request PostgREST. PostgREST menjalankannya setelah berganti ke peran pemanggil, sedangkan izinnya hanya diberikan kepada `anon` dan `authenticated`. Skrip `scripts/buat-akun.mjs` memakai `service_role`, sehingga permintaan pertamanya sudah ditolak:

```
42501 permission denied for schema school_gate
```

Ini diperagakan di PGlite dengan semua migration branch launch. Langkah 9, 10, dan 12 di [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md) bergantung pada skrip itu. Tes yang ada tidak menangkapnya karena stub di `scripts/lib/replay-migrations.mjs` tidak memiliki peran `service_role`.

**Usulan:** migration baru, misalnya `20261226090000_service_role_gate_access`, dipasang bersama migration launch lain.

```sql
begin;
grant usage on schema school_gate to service_role;
grant execute on function school_gate.check_request() to service_role;

-- Hak tabel ditulis eksplisit: tidak ada migration yang memberikannya, dan
-- Supabase sedang mengubah hak bawaan project baru menjadi opt-in.
grant select, update (full_name, role) on public.profiles to service_role;
grant insert on public.profile_role_changes to service_role;
commit;
```

Tanpa hak bawaan apa pun, kelima operasi skrip gagal sebelum potongan ini dan berhasil sesudahnya. Tes regresinya menambahkan `service_role` ke stub, lalu menjalankan kelima operasi itu. Setelah project produksi aktif, periksa juga keadaan nyatanya:

```sql
select has_schema_privilege('service_role', 'school_gate', 'usage'),
       has_table_privilege('service_role', 'public.profiles', 'select'),
       has_column_privilege('service_role', 'public.profiles', 'role', 'update'),
       has_table_privilege('service_role', 'public.profile_role_changes', 'insert');
```

## 3. Komponen dan batas kepercayaan

```mermaid
flowchart LR
  subgraph U["Tidak dipercaya: peramban"]
    SPA["SPA React<br/>AuthProvider, gerbang sesi, menu per peran"]
    LS[("localStorage<br/>access + refresh token")]
  end
  subgraph S["Dipercaya: Supabase"]
    GT["Supabase Auth<br/>kata sandi, TOTP, token, batas laju"]
    PR["PostgREST<br/>pre-request check_request()"]
    ST["Storage"]
    DB[("PostgreSQL<br/>RLS, RPC, profiles, audit")]
  end
  subgraph O["Operator"]
    CLI["buat-akun.mjs<br/>service_role"]
    DASH["Dashboard Supabase"]
  end
  CF["Cloudflare Workers<br/>aset statis, CSP, HSTS"] --> SPA
  SPA <--> LS
  SPA -->|"email, kata sandi, TOTP, CAPTCHA"| GT
  SPA -->|"Bearer JWT"| PR --> DB
  SPA -->|"Bearer JWT"| ST -->|"RLS storage.objects"| DB
  GT -->|"trigger auth.users"| DB
  CLI --> GT
  CLI --> PR
  DASH --> GT
```

| Komponen | Tanggung jawab | Yang tidak boleh dilakukannya |
| --- | --- | --- |
| SPA | Mengumpulkan kredensial dan menampilkan layar sesuai status | Memutuskan izin |
| Supabase Auth | Memeriksa kata sandi dan TOTP, menerbitkan dan memutar token | Menyimpan peran sekolah |
| Pre-request | Menolak permintaan Data API dari sesi yang tidak layak, termasuk ke RPC `SECURITY DEFINER` | Memutuskan akses per baris |
| RLS dan RPC | Memutuskan akses per baris dan per tindakan | Percaya parameter identitas dari klien |
| Skrip operator | Membuat akun dan menyetel ulang kata sandi | Berjalan di peramban atau CI |

Aturan tetap:

1. Peran dibaca dari `public.profiles` pada setiap permintaan, bukan dari klaim JWT, supaya perubahan langsung berlaku.
2. Metadata yang diisi pendaftar (`requested_role`, `full_name`) tidak pernah memberi akses.
3. Peran administrator tidak bisa diberikan atau dicabut lewat aplikasi (D22).
4. `service_role` hanya ada di komputer operator, di `.env.admin.local`.

## 4. Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan |
| --- | --- | --- |
| **A. Gerbang sesi tunggal di database** (dipilih) | Berlaku seketika untuk Data API dan Storage. Memakai pre-request dan policy yang sudah terpasang di semua tabel | Beberapa pencarian berindeks tambahan per permintaan. Kesalahan di satu fungsi berdampak ke semua layanan |
| B. Peran dan status di klaim JWT (custom access token hook) | Tanpa pencarian tambahan | Perubahan baru berlaku saat token diperbarui, sampai 1 jam. Ini justru masalah yang mau ditutup |
| C. Backend perantara di Worker dengan cookie `HttpOnly` | Token tidak terbaca skrip bila terjadi XSS | Semua lalu lintas Supabase harus lewat server baru, perlu perlindungan CSRF, dan sebagian besar klien ditulis ulang |

C layak dibuka lagi bila aplikasi kelak memuat skrip pihak ketiga. Sekarang risiko XSS ditekan oleh CSP dan ketiadaan sink XSS di `src` ([AUDIT_KEAMANAN.md](AUDIT_KEAMANAN.md)).

## 5. Gerbang sesi tunggal (**Usulan**)

### 5.1 Satu fungsi, satu jawaban

`school_private.session_gate()` mengembalikan satu alasan. Urutannya penting; yang pertama cocok menang.

| Urutan | Alasan | Syarat | Layar |
| --- | --- | --- | --- |
| 1 | `session_revoked` | `session_id` di JWT tidak ada lagi di `auth.sessions` | Keluar, lalu halaman login |
| 2 | `account_suspended` | `profiles.access_status` bukan `active` | "Akun dinonaktifkan, hubungi sekolah" dan tombol keluar |
| 3 | `mfa_required` | Punya faktor terverifikasi, tetapi sesi masih `aal1` | Kode 6 angka (sudah ada) |
| 4 | `password_change_required` | `profiles.must_change_password` | Formulir ganti kata sandi |
| 5 | `mfa_enrollment_required` | Administrator atau kepala sekolah tanpa faktor | Pendaftaran 2FA |
| 6 | `ok` | Selain di atas | Aplikasi |

Kode TOTP diminta sebelum ganti kata sandi karena Supabase menolak penggantian dari sesi `aal1` pada akun ber-2FA. Ganti kata sandi mendahului pendaftaran 2FA supaya kata sandi awal sudah tidak berlaku saat faktor didaftarkan. Ini urutan layar, bukan paksaan server.

**Batas gerbang.** Yang dijaga adalah Data API dan Storage, bukan API Supabase Auth. Akun nonaktif masih bisa login, dan orang yang memegang kata sandi awal masih bisa mengganti kata sandi atau mendaftarkan faktor dengan memanggil Auth langsung. Yang ditutup adalah akses ke data sekolah.

```sql
alter table public.profiles
  add column access_status text not null default 'active'
    check (access_status in ('active', 'suspended')),
  add column must_change_password boolean not null default false;

create function school_private.session_gate() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 'ok'  -- anon dan service_role
    when not exists (
      select 1 from auth.sessions s
      where s.id = nullif((select auth.jwt() ->> 'session_id'), '')::uuid
        and s.user_id = (select auth.uid())) then 'session_revoked'
    when p.access_status is distinct from 'active' then 'account_suspended'
    when f.enrolled and coalesce((select auth.jwt() ->> 'aal'), 'aal1') <> 'aal2' then 'mfa_required'
    when p.must_change_password then 'password_change_required'
    when not f.enrolled and p.role in ('administrator', 'principal') then 'mfa_enrollment_required'
    else 'ok'
  end
  from (select exists (
    select 1 from auth.mfa_factors m
    where m.user_id = (select auth.uid()) and m.status = 'verified') as enrolled) f
  left join public.profiles p on p.id = (select auth.uid());
$$;
revoke all on function school_private.session_gate() from public, anon, authenticated;
```

Baris `mfa_enrollment_required` **tidak ikut** di migration pertama. D24 menetapkan 2FA dipaksa setelah kedua peran itu mendaftar, supaya tidak ada yang terkunci.

### 5.2 Pemasangan tanpa menyentuh policy yang ada

Policy `zz_require_mfa_when_enrolled` sudah terpasang di semua tabel `public` ber-RLS dan `storage.objects`, dan semuanya memanggil `session_meets_mfa()`. Cukup ganti isi fungsi itu menjadi `select school_private.session_gate() = 'ok'`. Namanya menjadi kurang tepat, tetapi puluhan policy tidak perlu dibuat ulang; jelaskan lewat `comment on function`.

`check_request()` memakai fungsi yang sama dan mengirim alasannya sebagai pesan galat `42501`. Nama `mfa_required` tidak berubah karena dashboard dan antrean absensi luring sudah mengenalinya. Dua RPC dikecualikan:

- `record_auth_event`: audit login sebelum kode TOTP (sudah ada).
- `session_gate_status` (baru): mengembalikan alasan untuk pemanggil sendiri, tanpa parameter dan tanpa data lain.

### 5.3 Jalan keluar dari `password_change_required`

Kata sandi diganti lewat Supabase Auth, bukan PostgREST, jadi tandanya dilepas oleh trigger di `auth.users`, hanya ketika `encrypted_password` berubah. Pengguna tidak punya hak kolom untuk melepasnya sendiri.

Penyetelan ulang oleh operator menjalankan trigger yang sama. Karena itu skrip harus **menyetel kata sandi dulu, baru memasang tanda**. Bila pemasangan tanda gagal, baris itu dilaporkan gagal dan diulang. Skrip juga memerlukan hak `update (must_change_password)` untuk `service_role`.

### 5.4 Kontrak frontend

`TwoFactorGate` menjadi `SessionGate`, dengan aturan berikut:

1. Panggil `session_gate_status` **sebelum** peran dibaca. Akun yang tertahan ditolak `42501` saat membaca `profiles`, sehingga `useOwnRole` hanya tahu ada galat dan pengguna melihat pesan gagal memuat, bukan sebabnya. Bila pre-request hilang dan tinggal RLS yang menahan, hasilnya kosong dan terbaca sebagai `pending`.
2. Setiap alasan punya satu layar. Alasan yang tidak dikenal menahan halaman.
3. Panggil ulang saat token berganti dan saat Data API membalas `42501` dengan salah satu alasan di 5.1. Jangan me-remount halaman, supaya isian formulir tidak hilang.
4. **Luring bukan penolakan.** Bila jaringan putus, pakai hasil `ok` terakhir untuk `session_id` yang sama, supaya absensi luring tetap terbuka setelah halaman dimuat ulang. Bila belum pernah `ok`, tampilkan "Belum bisa memeriksa sesi" dan tombol coba lagi. Server tetap memeriksa saat antrean dikirim.
5. Selama RPC belum ada di database, pakai pemeriksaan 2FA yang sekarang.

## 6. Siklus hidup akun

```mermaid
stateDiagram-v2
  [*] --> BelumVerifikasi: daftar mandiri
  BelumVerifikasi --> Pending: email diverifikasi
  Pending --> Dicocokkan: admin mencocokkan identitas
  Dicocokkan --> Pending: admin membatalkan
  Dicocokkan --> Aktif: admin menetapkan peran
  [*] --> Aktif: akun CSV oleh operator
  Aktif --> Aktif: ganti peran (cabut tautan dan sesi)
  Aktif --> Nonaktif: admin menonaktifkan
  Nonaktif --> Aktif: admin memulihkan
```

"Aktif" belum berarti melihat data. Guru, murid, dan wali juga harus **ditautkan** ke data sekolah di `/tautan-akun`; tanpa tautan, RLS tidak mengembalikan baris.

| Tindakan | Status | Mekanisme |
| --- | --- | --- |
| Aktivasi | **Ada** | `verify_school_account_identity`, lalu `assign_school_role` |
| Penautan | **Ada** | `find_school_account`, `set_account_relationship`, wajib beralasan |
| Cabut sesi | **Ada**, seketika setelah bagian 5 | `admin_revoke_sessions` |
| Ganti peran | Siap, menunggu launch (D29) | `change_school_role` di branch `ai/claude-ganti-peran` |
| Nonaktif dan pulihkan | **Usulan** | `set_account_access(target, active, reason)` |
| Reset 2FA | **Usulan** (A-07) | `admin_reset_mfa(target, reason)` |

Aturan kedua RPC baru:

- Hanya administrator, dengan alasan 5 sampai 300 karakter. Sasarannya bukan diri sendiri dan bukan administrator lain; akun administrator diurus operator darurat (D22). Akibatnya sekolah tidak bisa kehilangan semua administrator lewat aplikasi.
- Menonaktifkan akun juga menghapus sesinya, tetapi mempertahankan tautan dan riwayat supaya bisa dibatalkan. Penghapusan data mengikuti alur retensi, bukan RPC ini.
- Reset 2FA menghapus faktor dan semua sesi. Kata sandi tidak berubah. Administrator wajib mengenali orangnya langsung, karena sesudahnya kata sandi saja cukup untuk masuk.
- Pemilik akun diberi tahu lewat `school_private.emit_notification`. Email "faktor dilepas" dari Supabase tidak bisa diandalkan di sini, karena penghapusan lewat SQL tidak melewati Supabase Auth.
- Tercatat di `security_audit_events` dengan jenis baru `account_suspended`, `account_restored`, dan `mfa_reset` serta kolom `reason`. `CHECK` tabel itu perlu diperluas.

`admin_reset_mfa` menghapus baris `auth.mfa_factors` langsung, sama seperti `admin_revoke_sessions` pada `auth.sessions`. Bila staging menolak hak itu, gantinya Edge Function dengan `auth.admin.mfa.deleteFactor`.

## 7. Alur utama

### 7.1 Masuk

```mermaid
sequenceDiagram
  actor P as Pengguna
  participant W as SPA
  participant A as Supabase Auth
  participant D as Data API + PostgreSQL
  P->>W: email dan kata sandi
  W->>A: signInWithPassword (+ token CAPTCHA)
  A-->>W: sesi aal1
  W->>D: record_auth_event('login')
  W->>D: session_gate_status()
  alt mfa_required
    D-->>W: mfa_required
    P->>W: kode 6 angka
    W->>A: challengeAndVerify
    A-->>W: sesi aal2
    W->>D: session_gate_status()
  end
  D-->>W: ok
  W->>D: baca peran, buka ruang kerja
```

Galat login tidak membedakan email yang tidak terdaftar dari kata sandi yang salah. Pilihan "Masuk sebagai" hanya mengubah tampilan.

### 7.2 Alur lain

| Alur | Langkah | Catatan |
| --- | --- | --- |
| Akun guru (fase 1) | CSV, `akun:buat`, tanda wajib ganti sandi, serahkan langsung, tautkan | Berhenti di temuan 1 sampai migration-nya terpasang |
| Daftar mandiri (fase 2) | Daftar, verifikasi email, pencocokan admin, aktivasi, penautan dengan KK atau akta (D26) | Tertutup selama fase guru (D19). Perlu SMTP, CAPTCHA, dan persetujuan privasi |
| Lupa kata sandi | Email, tautan ke `/kata-sandi`, kode TOTP bila ada 2FA, kata sandi baru | Jawaban layar sama untuk email terdaftar dan tidak. Sebelum SMTP siap: `--sandi-baru` |
| Logout karena diam | 30 menit, peringatan 1 menit, berlaku untuk semua tab | Hanya di klien; batas server ada di bagian 8 |
| Kehilangan perangkat | Admin mencabut sesi, mereset 2FA, pengguna mendaftar 2FA lagi | Administrator: lewat operator darurat |

## 8. Pengaturan Supabase Auth (**Usulan**)

Nilai hosted sekarang belum diverifikasi karena project dijeda. Catat nilai sebelum dan sesudahnya di IMPLEMENTATION_LOG. Jangan menjalankan `config push` dengan `config.toml` utuh.

| Pengaturan | Nilai | Alasan |
| --- | --- | --- |
| Masa access token | 3600 detik | Gerbang sesi menutup jeda pencabutan, jadi tidak perlu dipendekkan |
| Rotasi refresh token | Aktif, jeda 10 detik | Token curian yang dipakai ulang terdeteksi |
| Batas tidak aktif (Pro) | 2 jam | Menghentikan token yang disalin ke luar peramban. Baru diperiksa saat token diperbarui, jadi efektifnya sampai sekitar 3 jam |
| Batas umur sesi (Pro) | 24 jam | Logout 30 menit sudah membuat pengguna masuk ulang tiap hari |
| Satu sesi per pengguna | Mati | Guru memakai ponsel dan komputer |
| Panjang kata sandi | 8, dengan perlindungan kata sandi bocor (Pro) | Aturan simbol tidak ditambahkan; murid dan wali mudah lupa |
| Wajib kata sandi lama saat mengganti | Aktif setelah diuji | Sesi curian tidak bisa mengambil alih akun. `/kata-sandi` perlu kolom baru, dan alur pemulihan harus terbukti tetap berjalan |
| Pendaftaran | Mati di fase 1, aktif di fase 2 | D19 |
| CAPTCHA | Fase 2, site key lebih dulu, baru Supabase | Bila terbalik, semua login gagal |

Alur tautan email tetap `implicit`. PKCE mengharuskan tautan dibuka di peramban yang memintanya, sedangkan wali sering meminta di satu perangkat dan membuka email di perangkat lain.

## 9. Ancaman dan penahannya

| Ancaman | Penahan sekarang | Sesudah usulan |
| --- | --- | --- |
| Kata sandi ditebak atau bocor | Batas laju Auth, 2FA bila didaftarkan | CAPTCHA, 2FA wajib untuk dua peran, kata sandi awal wajib diganti |
| Token dicuri lewat XSS | CSP, tanpa skrip inline | Pencabutan seketika, batas sesi di server |
| Token `aal1` dipakai langsung ke API | Pre-request dan policy restrictive | Tetap |
| Pengguna menaikkan perannya sendiri | Hak kolom hanya `full_name` | Tetap; dua kolom baru juga tidak bisa ditulis pengguna |
| Mantan guru masih membuka data | Cabut sesi, tetapi ia bisa masuk lagi | `account_suspended`: login mungkin berhasil, data tetap tertutup |
| Administrator salah gunakan reset 2FA | Tidak berlaku | Alasan wajib, audit, notifikasi di aplikasi |
| Kunci `service_role` bocor | Tidak ada di repo atau CI | Tetap risiko terbesar. Putar kuncinya bila ragu; hapus dari komputer setelah undangan email dipakai |

## 10. Tahapan

| Tahap | Isi | Syarat selesai |
| --- | --- | --- |
| **0. Sebelum 5 Januari** | Migration `service_role` (bagian 2), tes regresi, tambahan di tabel GO_LIVE langkah 6 | Satu akun uji berhasil dibuat dan disetel ulang di produksi yang masih kosong |
| **1. Gerbang sesi** | Bagian 5 tanpa `mfa_enrollment_required`, `set_account_access`, `SessionGate`, tanda ganti sandi di skrip | Lolos staging: sesi yang dicabut ditolak pada permintaan berikutnya |
| **2. Pemulihan** | `admin_reset_mfa`, lalu `change_school_role` dari branch yang ada | Latihan HP hilang tanpa membuka dashboard Supabase |
| **3. 2FA wajib** | Baris `mfa_enrollment_required` (backlog nomor 8) | Kueri menunjukkan semua administrator dan kepala sekolah sudah punya faktor |
| **4. Fase wali** | SMTP, CAPTCHA, pendaftaran, pengaturan bagian 8, undangan email menggantikan kata sandi di CSV | UAT pendaftaran wali di GO_LIVE fase 2 |

Migration dipasang sebelum frontend-nya. Setelah data nyata masuk, tahap 1 sampai 3 wajib lewat staging dan backup (D14, D20).

**Gerbang staging untuk tahap 1.** Fungsi ini dilewati setiap permintaan, jadi periksa dulu dengan akun nyata: JWT memuat `session_id`, pemilik fungsi boleh membaca `auth.sessions`, login biasa dan `aal2` berjalan, dan waktu respons dashboard tidak memburuk.

**Cara membatalkan.** Pasang kembali isi lama `session_meets_mfa()` **dan** `check_request()` lewat migration baru; siapkan berkasnya sebelum rilis. Melepas pre-request saja tidak cukup karena policy tetap memanggil fungsi yang sama. Kolom baru boleh dibiarkan.

## 11. Matriks tes

| Kelompok | Yang diuji |
| --- | --- |
| Database (PGlite) | Setiap alasan di 5.1 untuk tiga jalur: RPC status, pre-request, dan baca tabel |
| Database | Pengguna tidak bisa menulis `access_status` dan `must_change_password` |
| Database | Kedua RPC baru: administrator berhasil; empat peran lain, `pending`, diri sendiri, dan sasaran administrator ditolak |
| Database | `anon` dan `service_role` melewati pre-request; kelima operasi `buat-akun.mjs` berhasil |
| Browser (API tiruan) | Satu layar per alasan, alasan tak dikenal menahan halaman, isian tidak hilang saat token berganti, absensi luring tetap terbuka |
| Staging (akun nyata) | Cabut sesi, nonaktif, reset 2FA, pemulihan kata sandi akun ber-2FA, akses Storage dari akun nonaktif |

## 12. Yang sudah dan belum dibuktikan

| Klaim | Bukti |
| --- | --- |
| `service_role` ditolak pre-request, dan potongan di bagian 2 memperbaikinya | Dijalankan di PGlite dengan semua migration, tanpa hak bawaan. Belum di hosted |
| Urutan alasan gerbang dan penolakan di tiga jalur | Purwarupa di PGlite: 9 kombinasi peran, faktor, status, dan sesi |
| Trigger melepas tanda ganti sandi, dan urutan skrip di 5.3 | Purwarupa di PGlite |
| Pemilik fungsi boleh membaca `auth.sessions` dan menghapus `auth.mfa_factors` di hosted | **Belum.** PGlite memakai tabel tiruan |
| Pemulihan kata sandi tetap berjalan bila kata sandi lama diwajibkan | **Belum** |
| Nilai Auth produksi | **Belum**; project dijeda |

Purwarupa itu tidak di-commit. Tes tetapnya ditulis bersama migration tiap tahap.

## 13. Pilihan yang dapat direvisi pemilik

1. **Batas server 2 jam dan 24 jam.** Lebih longgar berarti lebih jarang masuk ulang, tetapi token curian hidup lebih lama.
2. **Administrator boleh mereset 2FA kepala sekolah.** Alternatifnya hanya operator darurat: lebih ketat, tetapi kembali bergantung pada satu orang.
3. **Akun nonaktif mempertahankan tautannya.** Alternatifnya tautan langsung dilepas: lebih bersih untuk guru yang pindah, tetapi harus ditautkan ulang bila salah klik.
