# Email Auth berbahasa Indonesia

Email verifikasi, pemulihan kata sandi, undangan, dan pemberitahuan keamanan memakai template di `supabase/templates/`. Semua template dibuat oleh `scripts/build-email-templates.mjs` dari identitas di `src/config/school.ts`. Jangan sunting HTML-nya langsung: ubah generator atau config, lalu jalankan:

```sh
node scripts/build-email-templates.mjs
```

`tests/email-templates.test.mjs` gagal bila berkas basi, bila tautan tidak memakai `{{ .ConfirmationURL }}`, atau bila template memakai `{{ .Data.* }}`.

## Mengapa tanpa nama pengguna

Template sengaja tidak menyapa dengan nama. Metadata pendaftaran (`full_name`) diisi oleh siapa pun yang mendaftar, termasuk orang yang memakai alamat email orang lain. Bila nama itu dicetak di email, penipu dapat menitipkan teks atau tautan palsu di email resmi sekolah. Mengikuti saran dokumentasi Supabase, email auth tidak memuat data milik pengguna kecuali alamat lama/baru pada template ganti email.

## Syarat di produksi

1. **SMTP sendiri wajib.** Layanan email bawaan Supabase hanya mengirim ke alamat anggota tim organisasi Supabase; alamat lain ditolak (`email_address_not_authorized`), dan kuotanya per jam sangat kecil. Selain itu, project Free plan yang dibuat sejak 3 Juni 2026 tidak dapat mengubah template selama memakai email bawaan. Siapkan SMTP lebih dulu (mis. Resend, Brevo, atau SMTP Google Workspace sekolah), lalu verifikasi domain pengirim (SPF dan DKIM). Verifikasi DNS bisa memakan waktu sampai 1-2 hari, jadi mulai sedini mungkin.
2. **Naikkan batas email per jam.** Setelah SMTP dipasang lewat Dashboard, batasnya 30 email per jam untuk seluruh project. Pada hari pertama, banyak orang tua mendaftar dan meminta pemulihan bersamaan; atur di Authentication, lalu Rate Limits (mis. 150-300 per jam, sesuai kuota layanan SMTP). Bila batas habis, pengguna melihat galat `email rate limit exceeded`.
3. **Confirm email aktif** (Authentication, lalu Providers, lalu Email). Tanpa itu, email konfirmasi tidak pernah dikirim.
4. **Notifikasi keamanan**: aktifkan *Password changed*, *MFA factor enrolled*, dan *MFA factor unenrolled* di halaman yang sama dengan template.

## Memasang template di produksi

Dashboard Supabase, lalu Authentication, lalu Email Templates. Untuk tiap baris di bawah, salin subjek, lalu tempel seluruh isi berkas ke kolom isi (mode sumber/HTML).

| Template di Dashboard | Subjek | Berkas |
| --- | --- | --- |
| Confirm sign up | Konfirmasi email akun SI STIR HEBAT | `supabase/templates/confirmation.html` |
| Reset password | Atur ulang kata sandi SI STIR HEBAT | `supabase/templates/recovery.html` |
| Invite user | Undangan akun SI STIR HEBAT dari SDN 03 Wonosari | `supabase/templates/invite.html` |
| Change email address | Konfirmasi email baru akun SI STIR HEBAT | `supabase/templates/email_change.html` |
| Reauthentication | Kode verifikasi SI STIR HEBAT: {{ .Token }} | `supabase/templates/reauthentication.html` |
| Password changed | Kata sandi akun SI STIR HEBAT telah diganti | `supabase/templates/password_changed_notification.html` |
| MFA factor enrolled | Verifikasi dua langkah aktif di akun SI STIR HEBAT | `supabase/templates/mfa_factor_enrolled_notification.html` |
| MFA factor unenrolled | Verifikasi dua langkah dilepas dari akun SI STIR HEBAT | `supabase/templates/mfa_factor_unenrolled_notification.html` |

Subjek yang berlaku ada di `supabase/config.toml` (bagian `[auth.email.template.*]` dan `[auth.email.notification.*]`); tes memastikan tabel ini dan config tidak berbeda dari generator.

Jangan menjalankan `supabase config push` dengan `config.toml` utuh. Berkas itu memuat Site URL, redirect, dan pengaturan email lokal. Bila ingin memakai CLI, buat config minimal yang hanya berisi bagian template, lalu tinjau `supabase config diff` sebelum menyetujui.

## Uji setelah memasang

Dengan akun uji (bukan data murid nyata):

1. Daftar di `/daftar`. Email konfirmasi datang dalam bahasa Indonesia, tombolnya membuka `/login`.
2. Minta pemulihan di `/lupa-kata-sandi`. Tombol membuka `/kata-sandi`, kata sandi baru tersimpan, lalu email "Kata sandi ... telah diganti" datang.
3. Aktifkan 2FA di `/akun`. Email "Verifikasi dua langkah aktif" datang.
4. Periksa folder spam. Bila email masuk spam, periksa SPF/DKIM domain pengirim.
