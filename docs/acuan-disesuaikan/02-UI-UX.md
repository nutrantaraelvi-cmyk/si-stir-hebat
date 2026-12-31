# UI/UX Blueprint SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: [UI/UX Blueprint v1.0](../references/UI_UX_Blueprint_SI_STIR_HEBAT.md). Arti status ada di [README](README.md#cara-membaca-status).

## Yang berubah dari Blueprint v1.0

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 4 | Sitemap dengan menu bertingkat | Menu satu tingkat per peran | `src/utils/permissions.ts` |
| 5.1 | Ungu `#4C1D95`, latar abu-abu muda | Palet "pop": ungu `#5400c1`, krem, garis tinta tebal | D8, `src/styles/tokens.css` |
| 5.2 | Plus Jakarta Sans, Inter, Nunito, Fredoka | Poppins untuk semuanya | `src/styles/tokens.css`, belum ada nomor keputusan |
| 8 | Sidebar mulai 1024 px | Sidebar mulai 1000 px | `src/app/Header.tsx` |
| 7.4 | Pemilih profil anak | Semua anak yang terhubung tampil dalam satu halaman | Kode, belum ada nomor keputusan |
| 14 | Breadcrumb | Tidak dipakai | Blueprint memintanya hanya bila navigasi bertingkat |

[DESIGN_READ.md](../DESIGN_READ.md) masih menjelaskan palet terakota yang lama. Untuk warna, `tokens.css` yang berlaku.

# 1. Pendahuluan

Dokumen ini menetapkan arah tampilan untuk lima peran. Aturan data dan hak akses ada di [03-DATABASE.md](03-DATABASE.md) dan [04-RBAC.md](04-RBAC.md).

# 2. Visi produk dan prinsip UX

Delapan prinsip Blueprint v1.0 tetap: sederhana, berbasis peran, konsisten, responsif, efisien, aksesibel, dapat dipercaya, dan mengutamakan privasi. Tambahan dari proyek:

- **Kosong berbeda dari nol.** Absensi yang belum diisi, kebiasaan yang belum dicatat, dan nilai 0 punya tampilan sendiri.
- **Bahasa sesuai pembaca.** Murid disapa *kamu*, guru dan admin *Anda*, wali dan kepala sekolah *Bapak/Ibu*.
- **Gerak menghormati pengaturan perangkat.** Animasi berkurang bila pengguna memilih gerak minimal.

# 3. Pengguna dan kebutuhannya

| Peran | Persona ruang | Prioritas tampilan |
| --- | --- | --- |
| Murid | Si Penjelajah | Ajakan pendek, ikon jelas, sedikit teks |
| Guru | Si Penggerak | Cepat mengisi absensi dan jurnal |
| Orang tua/wali | Si Pendamping | Kabar anak dan tombol lapor izin |
| Kepala sekolah | Si Nakhoda | Hal yang menunggu keputusan |
| Administrator | Si Penjaga Sistem | Data rapi, pencarian layanan |

Rinciannya di [PANDUAN_PERSONA_RUANG.md](../PANDUAN_PERSONA_RUANG.md).

# 4. Arsitektur informasi dan sitemap

Menu utama memuat rute berikut. Tabel ini tentang menu. Hak baca di database bisa lebih luas, lihat [RBAC_MATRIX.md](../RBAC_MATRIX.md).

| Menu | Rute | Admin | Kepsek | Guru | Murid | Wali |
| --- | --- | :-: | :-: | :-: | :-: | :-: |
| Dashboard | `/dashboard` | ya | ya | ya | ya | ya |
| Data sekolah | `/sekolah` | ya | ya | ya | ya | ya |
| Akun sekolah | `/akun-sekolah` | ya | | | | |
| Tautan akun | `/tautan-akun` | ya | | | | |
| Perubahan data | `/perubahan-data` | ya | | | | |
| Absensi | `/absensi` | ya | ya | ya | ya | |
| Absensi guru | `/absensi-guru` | ya | ya | ya | | |
| Jurnal | `/jurnal` | ya | ya | ya | | |
| Modul ajar | `/modul-ajar` | ya | ya | ya | | |
| Dokumen | `/dokumen` | ya | ya | ya | | |
| Materi | `/materi` | | | ya | ya | ya |
| Tugas | `/tugas` | | | ya | ya | ya |
| Asesmen | `/asesmen` | | | ya | ya | ya |
| Jadwal | `/jadwal` | ya | ya | ya | ya | ya |
| 7 Kebiasaan | `/kebiasaan` | ya | ya | ya | ya | ya |
| Pengumuman | `/pengumuman` | ya | ya | ya | ya | ya |
| Notifikasi | `/notifikasi` | ya | ya | ya | ya | ya |
| Komunikasi | `/komunikasi` | | | ya | | ya |
| Supervisi | `/supervisi` | | ya | ya | | |
| Ruang Orang Tua | `/ruang-orang-tua` | | | | | ya |
| Laporan ketidakhadiran | `/laporan-ketidakhadiran` | ya | ya | ya | | ya |
| Penghapusan data | `/penghapusan-data` | ya | ya | | | |
| Audit log | `/audit` | ya | ya | | | |
| Akun | `/akun` | ya | ya | ya | ya | ya |

Halaman publik: `/` (beranda), `/login`, `/daftar`, `/lupa-kata-sandi`, dan `/kata-sandi`.

Menu dari Blueprint v1.0 yang tidak punya halaman sendiri:

| Menu Blueprint | Keadaannya |
| --- | --- |
| Pengaturan sistem | Belum ada di branch ini. Kalender dan Pengaturan sekolah menyusul sesudah launch (D38) |
| Laporan sekolah | Ekspor ada di tiap modul |
| Kelas Saya | Terbagi ke Absensi, Asesmen, dan 7 Kebiasaan |
| Daftar tugas guru | Belum ada dan belum diputuskan. Istilah "Tugas" sekarang dipakai untuk tugas murid |
| Data orang tua | Digabung ke Tautan akun |

# 5. Design system

## 5.1 Palet warna

| Peran warna | Token | Kode |
| --- | --- | --- |
| Utama, latar aplikasi | `--brand`, `--bg` | `#5400c1` |
| Utama saat disorot | `--brand-accent` | `#6a12e6` |
| Teks dan garis tepi | `--ink`, `--outline` | `#1a0b3b` |
| Teks sekunder | `--ink-soft` | `#3d2f5c` |
| Teks redup | `--muted` | `#5a4d75` |
| Kartu | `--paper` | `#ffffff` |
| Krem | `--cream` | `#fffbea` |
| Permukaan lembut | `--surface` | `#f3ecff` |
| Lilac | `--lilac`, `--brand-soft` | `#ece3ff`, `#C4B5FD` |
| Biru muda | `--sky`, `--sky-soft` | `#93C5FD`, `#E0F2FE` |
| Pink | `--pink`, `--pink-soft` | `#F9A8D4`, `#ffd6ec` |
| Kuning aksen | `--yellow` | `#ffe03d` |
| Pink kuat | `--hot-pink` | `#e6007e` |

| Status | Teks | Latar |
| --- | --- | --- |
| Informasi | `#1D4ED8` | `#DBEAFE` |
| Berhasil | `#15803D` | `#DCFCE7` |
| Perhatian | `#92400E` | `#FEF3C7` |
| Galat | `#B91C1C` | `#FCE7F3` |

Status selalu disertai teks, tidak hanya warna. Tema gelap **Belum ada**.

## 5.2 Tipografi

Poppins untuk judul, isi, formulir, dan ruang murid, dengan cadangan Figtree lalu Arial. Huruf masih dimuat dari Google Fonts. Memindahkannya ke berkas sendiri ada di urutan awal [backlog](../BACKLOG_SETELAH_LAUNCH.md).

## 5.3 Komponen antarmuka

| Komponen | Ketentuan sekarang | Berkas |
| --- | --- | --- |
| Kartu | Garis tinta, sudut 20-28 px, bayangan keras `0 4px 0` | `src/styles/tokens.css` |
| Tombol | Tinggi sentuh minimal 44 px, label kata kerja, tidak bergeser saat ditekan | `src/styles/global.css` |
| Judul halaman | Satu pola untuk semua halaman | `src/components/ui/PageHeader.tsx` |
| Tabel | Sebagian menjadi kartu di layar kecil (misalnya audit log). Rekap yang lebar digeser di dalam wadahnya, halaman tidak ikut bergeser | `src/components/ui/DataTable.tsx` |
| Lencana status | Teks dan warna | `src/components/ui/StatusBadge.tsx` |
| Dialog konfirmasi | Untuk tindakan yang sulit dibatalkan | `src/components/ui/ConfirmDialog.tsx` |
| Memuat, kosong, galat | Tiga komponen bersama | `src/components/ui/Feedback.tsx` |
| Lampiran | Daftar dan unduhan berkas privat | `src/components/ui/Attachments.tsx` |

Jarak memakai kelipatan 4, 8, 12, 16, 24, dan 32 px.

# 6. Spesifikasi dashboard

| Peran | Isi sekarang | Dari Blueprint, belum ada |
| --- | --- | --- |
| Admin | Jumlah siswa, guru, dan kelas aktif, pencarian layanan, daftar layanan | Aktivitas terbaru, status sistem |
| Kepala sekolah | Ringkasan sekolah, ajakan supervisi dan tinjau modul ajar, layanan pemantauan | Agenda supervisi, daftar dokumen yang menunggu |
| Guru | Ajakan absensi dan jurnal, layanan kelas dan profesional | Jadwal hari ini, modul ajar terakhir |
| Murid | Ajakan tugas dan materi, pengingat 7 Kebiasaan, layanan belajar | Jadwal hari ini, ringkasan kehadiran dan nilai |
| Wali | Ajakan lapor izin dan Ruang Orang Tua, layanan pendampingan | Ringkasan per anak langsung di dashboard |

Pengingat 7 Kebiasaan di dashboard murid hanya bantuan mengingat. Tandanya tidak disimpan ke server karena catatan resmi diisi wali (D6).

## 6.1 Aturan prioritas konten

Kelima aturan Blueprint v1.0 tetap: tindakan lebih dulu, angka harus jelas sumbernya, grafik berlabel, tanpa data pribadi murid di dashboard umum, dan kartu statistik dibatasi.

# 7. Alur pengguna

## 7.1 Login dan pengalihan dashboard

1. Pengguna membuka `/login`. Kartu peran hanya mengubah tampilan halaman.
2. Pengguna memasukkan email dan kata sandi.
3. Bila akun memakai verifikasi dua langkah, aplikasi meminta kode.
4. Aplikasi membaca peran dari database, lalu membuka `/dashboard`.
5. Akun `pending` melihat keterangan bahwa sekolah belum mengaktifkannya.
6. Pesan gagal tidak menyebutkan apakah email terdaftar.

## 7.2 Guru membuat modul ajar

1. Guru membuka `/modul-ajar` dan membuat modul baru.
2. Modul ditulis di formulir. Lampiran berkas untuk modul ajar belum ada.
3. Guru menyimpan sebagai draf.
4. Guru mengajukan. Kepala sekolah menyetujui atau mengembalikan dengan catatan.
5. Guru mendapat notifikasi, lalu memperbaiki dan mengajukan ulang bila dikembalikan.

## 7.3 Kepala sekolah melaksanakan supervisi

1. Kepala sekolah membuka `/supervisi`, memilih guru, dan mengisi jadwal serta fokus (Pra-Observasi).
2. Saat Observasi, tiga aspek diberi skor 1-4 dan catatan. Isian tersimpan otomatis.
3. Refleksi dan rekomendasi diisi di Pasca-Observasi.
4. Rencana, target, status, dan bukti diisi di Tindak Lanjut.
5. Kepala sekolah menerbitkan hasil. Setelah itu sesi terkunci, dan guru mendapat notifikasi.

## 7.4 Orang tua memantau anak

1. Wali membuka `/ruang-orang-tua`. Setiap anak yang terverifikasi tampil dengan catatan kehadirannya.
2. Nilai, tugas, materi, dan jadwal dibuka dari menu masing-masing.
3. Izin tidak masuk dikirim dari `/laporan-ketidakhadiran`.
4. Anak yang hubungannya dicabut langsung hilang dari semua halaman.

# 8. Strategi desain responsif

| Lebar | Pola |
| --- | --- |
| Di bawah 1000 px | Navigasi bawah: empat menu pertama dan "Lainnya" yang membuka laci. Konten satu kolom |
| 1000 px ke atas | Sidebar kiri, konten lebih lebar |

Penyesuaian kecil ada di sekitar 640 dan 760 px. Tes browser memakai 1280 x 900 dan 390 x 844. Enam ketentuan Blueprint v1.0 (tanpa gulir horizontal, area sentuh 44 px, dan seterusnya) tetap berlaku.

# 9. Pola navigasi dan interaksi

## 9.1 Navigasi desktop

Sidebar memuat identitas aplikasi, menu sesuai peran, penanda menu aktif, akun, dan keluar. Submenu dan sidebar yang bisa diciutkan tidak ada.

## 9.2 Navigasi mobile

Paling banyak lima tujuan di bawah layar, termasuk "Lainnya". Urutannya mengikuti urutan menu peran.

## 9.3 Umpan balik interaksi

| Tindakan | Status | Keterangan |
| --- | --- | --- |
| Berhasil hanya setelah server mengonfirmasi | Ada | |
| Gagal dengan langkah berikutnya | Ada | |
| Konfirmasi sebelum tindakan penting | Ada | Data dinonaktifkan atau diarsipkan, jarang dihapus |
| Penanda memuat dan kosong | Ada | |
| Akses ditolak tanpa membocorkan data | Ada | |
| Penanda koneksi putus | Ada | |
| Data diubah orang lain lebih dulu | Ada | Pengguna diminta memuat ulang |

# 10. Pengalaman formulir dan pengelolaan data

## 10.1 Standar formulir

Delapan standar Blueprint v1.0 tetap. Draf tersedia untuk modul ajar, dokumen, materi, tugas, asesmen, pengumuman, umpan balik, dan supervisi.

## 10.2 Standar tabel dan daftar

Daftar panjang dibagi per halaman, paling banyak 25 baris. Pencarian dan saringan tersedia sesuai kebutuhan modul. Bila data terpotong, layar memberi tahu.

# 11. Kondisi sistem

Enam kondisi (memuat, kosong, galat, offline, menunggu sinkron, berhasil) dipakai. "Menunggu sinkron" hanya berlaku pada absensi siswa.

## 11.1 Koneksi terbatas

- Halaman dimuat bertahap per rute.
- Tanda kehadiran siswa disimpan di perangkat per akun, paling banyak 50 catatan, lalu dikirim saat koneksi kembali.
- Service worker menyimpan berkas aplikasi. Data sekolah lain tidak bisa dibuka tanpa koneksi.

# 12. Aksesibilitas dan usability

Target WCAG 2.2 AA tetap. Label, fokus yang terlihat, navigasi keyboard, dan pengurangan gerak sudah dipakai. Audit menyeluruh dengan pembaca layar **belum dilakukan**.

# 13. Keamanan dalam pengalaman pengguna

Menyembunyikan menu bukan pengaman. Semua batas akses ditegakkan RLS dan RPC. Sesi berakhir setelah 30 menit tidak aktif dengan peringatan satu menit sebelumnya.

# 14. Standar template halaman

1. Navigasi sesuai peran, notifikasi, dan akun.
2. Judul halaman dengan keterangan singkat.
3. Tindakan utama di dekat judul.
4. Isi: formulir, daftar, atau kartu.
5. Keadaan memuat, kosong, galat, dan berhasil.

# 15. Pengujian dan kriteria penerimaan

Tujuh area uji Blueprint v1.0 tetap dan dijalankan lewat [PANDUAN_UAT.md](../PANDUAN_UAT.md).

## 15.1 Checklist kesiapan

| Butir | Status |
| --- | --- |
| Dashboard lima peran | Ada |
| Sitemap ditinjau sekolah | Belum, bagian dari UAT |
| Token dan komponen utama | Ada |
| Desktop dan ponsel | Ada |
| Tablet | Ada, tanpa tes otomatis khusus |
| Validasi dan umpan balik formulir | Ada |
| Keadaan sistem | Ada |
| Diuji dengan skenario tiap peran | Berjalan (D40) |

# 16. Tahapan implementasi

Tahap 1 sampai 6 Blueprint v1.0 sudah dikerjakan. Yang tersisa adalah tahap 7, uji kemudahan pakai bersama pengguna sekolah: staf dulu, wali dan murid pada fase 2.

# 17. Penutup

Desain dianggap berhasil bila tiap peran bisa menyelesaikan tugas utamanya dari HP tanpa bantuan. Halaman yang sudah selesai tidak diubah gayanya tanpa permintaan pemilik.
