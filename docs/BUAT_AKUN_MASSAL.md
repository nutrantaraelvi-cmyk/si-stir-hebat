# Buat akun massal

Membuat banyak akun guru, kepala sekolah, siswa, dan wali sekaligus dari satu file CSV.
Akun langsung aktif: email dianggap terverifikasi dan peran langsung terpasang.
Akun administrator tidak dibuat lewat cara ini.

## 1. Isi file CSV

Salin `docs/templates/akun.csv`, lalu isi tiga kolom:

| email | nama | peran |
|---|---|---|
| budi.guru@contoh.id | Budi Santoso | guru |

Peran yang diterima: `guru`, `kepala sekolah` (atau `kepsek`), `siswa`, `wali` (atau `orang tua`).
File bisa dibuat di Excel lalu disimpan sebagai CSV. Pemisah koma maupun titik koma sama-sama bisa.

## 2. Periksa file

```
npm run akun:buat -- akun.csv
```

Perintah ini hanya memeriksa isi file dan tidak membuat apa pun. Kalau ada baris yang salah, nomor barisnya akan ditampilkan.

## 3. Pasang kunci admin (sekali saja)

Buat file `.env.admin.local` di folder proyek:

```
SUPABASE_SERVICE_ROLE_KEY=isi-dengan-kunci-service-role
```

Kunci ini ada di Supabase Dashboard > Project Settings > API Keys (`service_role` atau secret key).
File ini sudah diabaikan git. Jangan kirim kunci ini ke siapa pun.

## 4. Buat akunnya

```
npm run akun:buat -- akun.csv --jalankan
```

Kalau ada lebih dari satu administrator, tambahkan `--admin=email-anda@contoh.id`.
Nama administrator itu yang tercatat di riwayat perubahan peran.

Hasilnya:
- Email yang sudah terdaftar dilewati.
- File `akun-hasil.csv` berisi kata sandi awal tiap akun. Bagikan ke pemiliknya, lalu **hapus file itu**.
- Minta tiap pengguna mengganti kata sandi di menu Ganti kata sandi setelah masuk pertama kali.

Menautkan akun ke data guru atau siswa tetap dilakukan di halaman Akun sekolah.
