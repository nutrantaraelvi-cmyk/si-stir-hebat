# Catatan kegiatan pemrosesan data pribadi

**DRAF untuk ditinjau sekolah.** Disusun agen pada 27 Desember 2026 dari kode, migration, dan keputusan di repo. Belum disahkan kepala sekolah, belum ditinjau petugas pelindungan data, dan bukan nasihat hukum.

Undang-Undang 27/2022 Pasal 31 mewajibkan sekolah mencatat seluruh kegiatan pemrosesan data pribadi. PP 33/2026 Pasal 74 ayat (2) menetapkan 13 unsur minimalnya (huruf a sampai m). Dokumen ini memuat ketiga belasnya. Penilaian risikonya ada di [PENILAIAN_DAMPAK_PDP.md](PENILAIAN_DAMPAK_PDP.md).

**Cara memakai**

1. Salin dokumen ini ke arsip sekolah, lalu isi bagian dalam kurung siku di salinan itu. Repo ini publik, jadi nama dan kontak orang tidak ditulis di sini.
2. Periksa kolom **Dasar (usulan)** dan setiap tulisan *belum ditetapkan*. Keduanya butuh keputusan sekolah.
3. Kepala sekolah mengesahkan salinan yang sudah lengkap.
4. Perbarui bila ada perubahan (Pasal 74 ayat (7)), misalnya modul baru, penyedia layanan baru, atau masa simpan baru.

## 1. Penanggung jawab (huruf a dan b)

| Peran | Pihak | Kontak |
| --- | --- | --- |
| Pengendali data pribadi | SDN 03 Wonosari, Kabupaten Boalemo, Gorontalo | [alamat, telepon, email sekolah] |
| Penanggung jawab | Kepala sekolah: [nama] | [kontak] |
| Petugas pelindungan data pribadi (PPDP) | [nama; boleh dari luar sekolah, Pasal 144 ayat (2)] | [kontak] |
| Administrator aplikasi (minimal dua orang) | [nama] | [kontak] |
| Operator teknis | [nama] | [kontak] |

Pengendali bersama: tidak ada yang diketahui. [Sekolah memastikan apakah Dinas Pendidikan ikut menentukan tujuan pemrosesan di aplikasi ini.]

Penyedia layanan yang memproses data atas nama sekolah (prosesor) ada di bagian 5.

## 2. Kegiatan pemrosesan (huruf c sampai h, dan k)

Singkatan pembaca: **A** administrator, **K** kepala sekolah, **G** guru yang bertugas, **M** murid yang bersangkutan, **W** orang tua atau wali yang hubungannya sudah diverifikasi. Rinciannya di [RBAC_MATRIX.md](RBAC_MATRIX.md). Operator teknis dapat membuka seluruh database untuk pemeliharaan dan pemulihan.

Kode dasar yang diusulkan:

- **S**: persetujuan. Untuk data anak, persetujuan orang tua atau wali (UU Pasal 25; PP Pasal 38 ayat (2)).
- **P**: tugas pelayanan publik atau pelaksanaan kewenangan (PP Pasal 30 ayat (3) huruf e).

| No. | Kegiatan dan tujuan | Subjek data | Jenis data | Sumber | Dasar (usulan) | Yang dapat membaca | Masa simpan |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Akun dan masuk aplikasi.** Mengenali pengguna dan memberi hak akses | Semua pengguna | Nama, email, kata sandi teracak, peran, versi dan waktu persetujuan, faktor 2FA | Pengguna sendiri saat mendaftar, atau CSV akun yang disusun sekolah | P untuk pegawai, S untuk murid dan wali | Pemilik akun; A untuk akun yang menunggu verifikasi | *Belum ditetapkan* untuk akun yang tidak aktif |
| 2 | **Data induk.** Daftar guru, murid, kelas, dan penugasan | Guru, murid | Nama, nomor induk (NIP atau NISN), kelas, mapel, status aktif | Administrator, dari data sekolah | P; S untuk murid | A, K; G untuk murid di kelasnya; M data sendiri | Selama terdaftar + 5 tahun ajaran |
| 3 | **Hubungan wali dan anak.** Membatasi wali ke anaknya sendiri | Murid, wali | Pasangan akun wali dan murid, waktu dan pelaku verifikasi, alasan | Administrator, setelah melihat Kartu Keluarga atau akta (D26). Salinan dokumen tidak disimpan | S | A | Ikut data induk; riwayatnya 5 tahun |
| 4 | **Absensi murid** | Murid | Tanggal, status hadir, sakit, izin, atau alpa, catatan koreksi | Guru, atau impor Excel | P; S | A, K, G, M; W 30 catatan terakhir | Selama terdaftar + 5 tahun ajaran |
| 5 | **Laporan ketidakhadiran.** Wali memberi kabar | Murid, wali | Tanggal, jenis, alasan tertulis, dan lampiran foto atau PDF sampai 5 MB. Alasan dan lampiran, misalnya surat dokter, **dapat memuat data kesehatan**. Catatan guru | Wali | S | A, K, G, W | Selama terdaftar + 5 tahun ajaran, mengikuti absensi [mohon dipastikan] |
| 6 | **Materi dan tugas** | Murid, guru | Jawaban tugas berupa teks, lampiran materi dari guru, umpan balik | Guru dan murid | P; S | Jawaban: G dan M. Umpan balik terbit: A, K, G, M, W | *Belum ditetapkan* |
| 7 | **Penilaian** | Murid | Nilai, status terbit, riwayat koreksi | Guru | P; S | A dan K termasuk draf (akan dibatasi, D31 nomor 22), G; M dan W setelah terbit | Selama terdaftar + 5 tahun ajaran |
| 8 | **7 Kebiasaan.** Pembinaan karakter | Murid | Tujuh isian harian dan catatan bebas sampai 1.000 karakter tentang kebiasaan di rumah | Wali; guru memvalidasi | S | A, K, G, M, W | *Belum ditetapkan* |
| 9 | **Percakapan guru dan wali** | Murid, guru, wali | Isi pesan sampai 4.000 karakter | Guru dan wali | S | Hanya guru dan wali yang bercakap | 1 tahun ajaran |
| 10 | **Jurnal dan modul ajar** | Guru, dan murid bila disebut dalam teks | Catatan mengajar, modul | Guru | P | Jurnal: A, K, G penulis. Modul: G penulis; A dan K setelah diajukan | Jurnal: selama terdaftar + 5 tahun ajaran. Modul: *belum ditetapkan* |
| 11 | **Absensi guru** | Guru | Jam masuk dan pulang, pengajuan koreksi beserta alasan | Guru | P | A, K, guru sendiri | *Belum ditetapkan* |
| 12 | **Supervisi akademik** | Guru, dan murid bila tampak pada bukti | Hasil observasi, umpan balik, berkas bukti (PDF atau foto) | Kepala sekolah | P | K; guru yang disupervisi setelah terbit | Bukti: 1 tahun ajaran. Catatan: *belum ditetapkan* |
| 13 | **Dokumen sekolah** | Guru, dan orang lain yang disebut dalam dokumen | Berkas, versi, catatan tinjauan | Guru, administrator | P | A, K, guru pemilik | *Belum ditetapkan* |
| 14 | **Permintaan perubahan dan penghapusan data** | Murid, guru, wali | Isi permintaan, nama pemohon, keputusan | Murid untuk perubahan; administrator untuk penghapusan | P | Perubahan: A, K (audit), M. Penghapusan: A, K | Riwayat: 5 tahun |
| 15 | **Pengumuman dan notifikasi** | Semua pengguna | Penerima, rujukan kejadian, waktu dibaca | Sistem | P | Pemilik notifikasi | *Belum ditetapkan* |
| 16 | **Catatan keamanan dan jejak perubahan** | Semua pengguna | Waktu masuk dan keluar, perubahan peran, pelaku, nilai lama dan baru. Supabase Auth juga mencatat alamat IP dan jenis browser | Sistem | P | A, K; sebagian riwayat hanya A atau hanya K | 5 tahun. Log di sisi Supabase mengikuti paket [belum diperiksa] |
| 17 | **Laporan galat aplikasi** (setelah PR 2 tayang) | Pengguna yang masuk | Pesan galat dan jejak teknis yang sudah disamarkan, halaman, akun | Browser pengguna | P | A | Terbaca 30 hari, lalu terhapus saat laporan baru masuk |

Masa simpan diambil dari keputusan D5 dan D32 di [DECISIONS.md](DECISIONS.md). Buku induk, rapor, dan ijazah beserta daftar kelulusan dikecualikan dari penghapusan (D32, menunggu konfirmasi pemilik).

**Data yang tidak dikumpulkan aplikasi.** Tidak ada kolom untuk NIK, tanggal lahir, alamat rumah, nomor telepon murid atau wali, data biometrik, lokasi, atau data keuangan. Isian bebas dan lampiran tetap bisa memuatnya bila pengguna menuliskannya.

## 3. Pemenuhan hak (huruf i)

| Hak | Cara sekarang | Batas waktu |
| --- | --- | --- |
| Akses dan salinan | Murid dan wali membaca datanya di aplikasi. Salinan disusun administrator secara manual; belum ada tombol unduh seluruh data satu orang | 3 x 24 jam (PP Pasal 77 dan 78) |
| Perbaikan | Murid lewat **Ajukan perubahan data** di halaman Akun; pihak lain lewat administrator | 3 x 24 jam (UU Pasal 30) |
| Menarik persetujuan | Disampaikan ke sekolah. Administrator menonaktifkan data dan melepas tautan akun | 3 x 24 jam (UU Pasal 40) |
| Menunda atau membatasi | Disampaikan ke sekolah, dikerjakan manual | 3 x 24 jam (UU Pasal 41) |
| Penghapusan | Administrator mencatat permintaan, kepala sekolah memutuskan, administrator melaksanakan ([PROSEDUR_RETENSI_OPERATOR.md](PROSEDUR_RETENSI_OPERATOR.md)). Pemohon diberi tahu tertulis | Pemberitahuan 3 x 24 jam sebelum atau setelah penghapusan (PP Pasal 87) |

Identitas pemohon diverifikasi sebelum permintaan dipenuhi. Untuk data anak, pemohon adalah anak itu sendiri atau orang tua atau walinya (PP Pasal 38 ayat (5)).

## 4. Aliran data (huruf j)

```mermaid
flowchart LR
  P["Pengguna<br/>browser atau ponsel"] -->|"HTTPS"| C["Cloudflare<br/>berkas aplikasi"]
  P -->|"HTTPS"| S["Supabase<br/>akun, database, berkas"]
  P -.->|"IP dan jenis browser"| G["Google Fonts<br/>huruf tampilan"]
  P -.->|"tanda teknis,<br/>bila CAPTCHA aktif"| T["Cloudflare Turnstile"]
  S -.->|"alamat email,<br/>setelah SMTP aktif"| E["Penyedia email"]
  S --> B["Backup harian Supabase<br/>7 hari, setelah paket Pro"]
  A["Administrator, guru,<br/>kepala sekolah"] -->|"ekspor CSV, XLSX, PDF"| F["Berkas di perangkat staf"]
```

- Data sekolah tidak tersimpan di Cloudflare. Cloudflare hanya melayani berkas aplikasi.
- Browser menyimpan sesi masuk, pilihan tampilan, peran terakhir, berkas aplikasi, dan absensi yang belum terkirim.
- Berkas ekspor dan CSV akun berada di luar kendali aplikasi. Staf yang mengunduhnya bertanggung jawab menyimpan dan menghapusnya.

## 5. Penyedia layanan dan transfer ke luar negeri (huruf a, h, dan m)

Susunannya mengikuti PP Pasal 74 ayat (5) dan Pasal 161-165.

| Penyedia | Lingkup | Data yang diterima | Lokasi server | Status | Perjanjian pemrosesan data |
| --- | --- | --- | --- | --- | --- |
| Supabase | Akun, database, berkas, backup | Seluruh data pada bagian 2 | [belum dipastikan; lihat Project Settings di dashboard] | Dipakai | [belum diperiksa] |
| Cloudflare (Workers) | Menayangkan aplikasi | Alamat IP dan data teknis kunjungan | Jaringan global | Disiapkan | [belum diperiksa] |
| Cloudflare Turnstile | Membedakan manusia dan robot | Tanda teknis dari browser | Jaringan global | Belum aktif | [belum diperiksa] |
| Google Fonts | Huruf tampilan | Alamat IP dan jenis browser | Jaringan global | Dipakai; akan dihapus ([backlog](BACKLOG_SETELAH_LAUNCH.md) nomor 3) | Tidak ada |
| Penyedia email (usulan D18: Brevo) | Email verifikasi dan pemulihan | Alamat email, isi email | [diisi setelah dipilih] | Belum dipilih | [belum diperiksa] |

Untuk setiap penyedia di luar Indonesia, sekolah memastikan salah satu dasar berikut secara berurutan (PP Pasal 165):

1. Negara penerima punya tingkat pelindungan yang setara atau lebih tinggi. Daftar negaranya ditetapkan Lembaga (Pasal 168 ayat (2)).
2. Ada pelindungan yang memadai dan mengikat, misalnya perjanjian pemrosesan data dengan penyedia.
3. Subjek data menyetujui transfer itu, setelah menerima informasi menurut Pasal 164.

## 6. Pengamanan (huruf l)

**Teknis, sudah ada di kode**

- Hak akses ditegakkan di database (RLS) untuk setiap tabel, bukan hanya di tampilan.
- Seluruh koneksi memakai HTTPS. Berkas disimpan di bucket privat.
- 2FA tersedia. Akun yang sudah mendaftarkannya wajib memasukkan kode sebelum data dapat dibaca.
- Sesi berakhir setelah 30 menit tanpa aktivitas.
- Jejak perubahan tidak dapat diubah atau dihapus pengguna.
- Pemindaian secret, dependensi, dan kode berjalan di setiap perubahan.

**Organisasi, perlu dijalankan sekolah**

- Dua administrator dan satu kepala sekolah, semuanya dengan 2FA (D22-D24).
- Persetujuan orang tua disimpan di arsip sekolah sebelum data anak dimasukkan (D27).
- Backup harian dan uji restore tiap semester (D17, D33).
- Akun staf yang berhenti dinonaktifkan pada hari terakhir bekerja. [Penanggung jawab: ...]
- Prosedur kegagalan pelindungan data. *Belum ada*, lihat [PENILAIAN_DAMPAK_PDP.md](PENILAIAN_DAMPAK_PDP.md) bagian 5.

## 7. Pengesahan dan riwayat

| Versi | Tanggal | Perubahan | Disahkan oleh |
| --- | --- | --- | --- |
| Draf 1 | 27 Desember 2026 | Susunan awal dari kode dan keputusan | Belum disahkan |

## Sumber

- PP 33/2026 dibaca dari [salinan pindaian](https://docs.paralegal.id/PP/2026/PP-33-2026.pdf), hanya pasal yang dikutip. Belum dicocokkan dengan salinan JDIH.
- UU 27/2022 dibaca dari [Wikisource](https://id.wikisource.org/wiki/Undang-Undang_Republik_Indonesia_Nomor_27_Tahun_2022).
- Kondisi aplikasi: migration sampai `20261225100000`, [RBAC_MATRIX.md](RBAC_MATRIX.md), [ARSITEKTUR_DATABASE.md](ARSITEKTUR_DATABASE.md), dan [DECISIONS.md](DECISIONS.md). Database produksi tidak diperiksa karena project sedang dijeda.
