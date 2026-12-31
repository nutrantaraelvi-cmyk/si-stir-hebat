# Buat akun massal

Membuat banyak akun guru, kepala sekolah, siswa, dan wali sekaligus dari satu file CSV.
Akun langsung aktif: email dianggap terverifikasi dan peran langsung terpasang.
Akun administrator tidak dibuat lewat cara ini.

## 1. Isi file CSV

Salin `docs/templates/contoh-akun.csv` menjadi `akun.csv` di folder proyek (nama itu diabaikan git, jadi tidak ikut terkirim). Hapus baris contohnya, lalu isi tiga kolom:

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
- File `akun-hasil.csv` berisi kata sandi awal tiap akun. Bagikan ke pemiliknya, lalu **hapus file itu**. Skrip menolak berjalan bila file hasil yang lama masih ada, supaya kata sandi yang belum dibagikan tidak tertimpa.
- Minta tiap pengguna mengganti kata sandi di menu Ganti kata sandi setelah masuk pertama kali.

Menautkan akun ke data guru atau siswa tetap dilakukan di halaman Akun sekolah.

## 5. Setel ulang kata sandi tanpa email

Dipakai bila pemulihan lewat email belum berfungsi (SMTP belum siap), atau pemilik akun tidak bisa membuka emailnya. Bila email sudah berjalan, pakai menu **Lupa kata sandi** di halaman masuk.

1. Pastikan dulu siapa yang meminta. Jangan memproses permintaan dari nomor atau grup yang tidak dikenal.
2. Isi CSV hanya dengan akun yang bermasalah. Emailnya harus sudah terdaftar, dan nama serta perannya harus sama dengan yang ada di akun itu. Baris yang tidak cocok dilewati, sehingga salah ketik email tidak mengubah akun orang lain. Akun administrator tidak bisa disetel ulang lewat cara ini.
3. Periksa, lalu jalankan:

```
npm run akun:buat -- akun.csv --sandi-baru
npm run akun:buat -- akun.csv --sandi-baru --jalankan
```

Kata sandi baru ada di `akun-sandi-baru-hasil.csv`. Bagikan langsung ke orangnya, lalu **hapus file itu**. Minta ia menggantinya setelah masuk. 2FA akun itu tidak berubah. Bila HP-nya hilang atau akunnya dipakai orang lain, cabut juga sesinya lewat **Log audit**, tombol **Cabut sesi akun ini**.
