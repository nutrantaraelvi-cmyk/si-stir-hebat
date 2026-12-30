# Impor murid

Memasukkan semua murid beserta kelasnya sekaligus dari satu file CSV. Semua baris disimpan bersama, atau tidak sama sekali.

Persetujuan orang tua (D27) harus sudah terkumpul sebelum data murid dimasukkan. Impor boleh dilakukan bertahap per kelas.

Data dasar sekolah (tahun ajaran aktif dan Kelas 1-6) harus sudah terisi, dan migration `20261230090300_import_students` harus sudah diterapkan.

## 1. Isi file CSV

Salin `docs/templates/contoh-murid.csv` menjadi `murid.csv` di folder proyek. Nama itu diabaikan git, jadi data murid tidak ikut terkirim ke GitHub. Hapus baris contohnya, lalu isi tiga kolom:

| kode | nama | kelas |
|---|---|---|
| CONTOH-001 | Data Contoh Murid Satu | Kelas 1 |

- **kode**: unik untuk tiap murid, misalnya nomor induk sekolah. Isinya huruf, angka, garis bawah, atau tanda hubung, paling banyak 30 karakter.
- **kelas**: tulis `Kelas 1` atau cukup `1`.
- Di Excel, format kolom kode sebagai **Teks** sebelum mengisi. Bila tidak, angka nol di depan hilang dan NISN berubah.
- Simpan sebagai **CSV UTF-8**.

## 2. Periksa file

```
npm run murid:impor -- murid.csv
```

Perintah ini hanya membaca file. Bandingkan jumlah murid per kelas dengan daftar sekolah.

## 3. Simpan

Kunci admin dipasang sekali saja, lihat langkah 3 di [BUAT_AKUN_MASSAL.md](BUAT_AKUN_MASSAL.md).

```
npm run murid:impor -- murid.csv --jalankan
```

Kalau ada lebih dari satu administrator, tambahkan `--admin=email-anda@contoh.id`.

Bila ada masalah (kelas tidak ditemukan, kapasitas kurang, kode dipakai murid lain), nomor barisnya ditampilkan dan tidak ada yang disimpan. Perbaiki file, lalu jalankan lagi. Murid yang sudah masuk tidak akan ganda.

Setelah selesai, simpan `murid.csv` di tempat aman atau hapus. Skrip ini tidak memindahkan murid antarkelas dan tidak mengubah nama; lakukan itu di halaman **Data sekolah**.
