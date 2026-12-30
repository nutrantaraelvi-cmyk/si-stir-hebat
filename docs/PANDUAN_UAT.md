# Panduan UAT per Peran

Status: rancangan pengujian — belum dijalankan pada akun sekolah nyata
Tanggal: 14 November 2026, diperbarui 24 Desember 2026 (target uji mengikuti D20; skenario 2FA dan absensi offline)
Penulis: Qoder, Codex, Claude

Gunakan panduan ini bersama [checklist UAT](UAT_CHECKLIST.md). Bagian 9 mencakup komunikasi, kebiasaan siswa, notifikasi, laporan ketidakhadiran wali, dokumen sekolah di `/dokumen`, dan absensi guru. Pengujian unit/database dan browser dengan API tiruan memberi bukti lokal. Catat hasil UAT akun sekolah pada salinan checklist kandidat. Sertakan alias peran dan perangkat yang diuji agar bukti dapat ditelusuri saat versi kandidat berganti. Isi checklist hanya dengan hasil dari target yang tercatat di tabel kandidat. Skenario yang harus lulus sebelum guru mulai terdaftar di [Skenario kritis](UAT_CHECKLIST.md#skenario-kritis-sebelum-5-januari).

## 1. Prasyarat

- Lingkungan: sampai baris data nyata pertama masuk, UAT dijalankan di project produksi yang masih kosong (D20). Pakai **hanya data sintetis** berlabel "Data Contoh", bukan identitas siswa, guru, atau wali nyata. Tulis "Data Contoh" di **nama** setiap akun, guru, murid, tahun ajaran, mata pelajaran, dan kelas uji, misalnya "Data Contoh Guru A". Identitas sekolah, tahun ajaran 2026/2027, delapan mata pelajaran, dan Kelas 1-6 yang sudah ada di produksi adalah data asli: bila diubah saat uji, kembalikan seperti semula, termasuk status aktifnya. Setelah UAT, data uji dihapus dengan [bersihkan-data-uji.sql](../supabase/operasional/bersihkan-data-uji.sql) ([GO_LIVE langkah 11](GO_LIVE_2027-01.md)). Setelah ada data nyata, UAT kembali ke project staging.
- Build: alamat Cloudflare dari GO_LIVE langkah 5, atau `npm run build` + `npm run preview` dengan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` terisi. Jika halaman login menampilkan panel "Mode demo aktif", konfigurasi Supabase tidak valid — hentikan UAT dan perbaiki konfigurasi.
- Siapkan akun sintetis K, G, S, dan W lewat [CSV](BUAT_AKUN_MASSAL.md). Untuk administrator, ikuti [panduan aktivasi](AKTIVASI_DAN_RILIS.md).
- Akun P (menunggu) dan P-AKT (calon yang diaktifkan) harus mendaftar sendiri. Selama fase guru pendaftaran ditutup (D19), jadi bagian 4, AD-14, dan pemulihan kata sandi lewat email (UM-05) dijalankan pada fase 2, setelah pendaftaran dibuka dan email siap.

| Kode | Peran | Keperluan data |
|------|-------|----------------|
| A | administrator | — |
| K | principal (kepala sekolah) | — |
| G | teacher (guru) | profil guru tertaut ke akun, penugasan aktif |
| S | student (siswa) | profil siswa tertaut ke akun, anggota kelas aktif |
| W | parent (wali) | relasi wali–siswa terverifikasi ke S |
| P | pending | akun baru tanpa penetapan peran |

- Data sintetis minimum: satu tahun ajaran aktif, satu semester aktif, satu mata pelajaran, satu kelas (kapasitas cukup), dua siswa (S dan siswa kedua), keanggotaan kelas, satu penugasan guru, satu pengumuman terbit, satu jadwal, satu modul ajar, satu materi, satu tugas, satu asesmen.
- Tambahkan kelas dan penugasan guru kedua untuk memeriksa batas antar kelas. Siapkan relasi wali yang bisa dicabut setelah uji akses dan alamat email uji untuk konfirmasi akun serta pemulihan kata sandi. Periksa pengalihan `/login` dan `/kata-sandi` pada kandidat.
- Browser: desktop 1280×900 dan ponsel 390×844. Uji keyboard (Tab/Shift+Tab/Enter/Escape) pada tiap formulir utama.
- Jangan mencatat kata sandi, token, atau isi `.env.local` di laporan; gunakan label akun A/K/G/S/W/P.

## 2. Cara mencatat hasil

Isi kolom **Hasil** dengan `Lulus`, `Gagal`, atau `Terblokir`, diikuti tanggal dan inisial penguji (contoh: `Lulus 2026-11-20/AR`). Untuk kegagalan, tulis langkah yang gagal, pesan di layar, dan simpan tangkapan layar di luar repo. Jangan mengubah kode atau migration saat UAT.

## 3. Skenario umum (semua peran)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| UM-01 | Buka `/login`, masuk dengan email tidak terdaftar atau kata sandi salah. | Pesan galat masuk tampil (role `alert`), tidak ada sesi, tidak ada data sekolah. | |
| UM-02 | Masuk sebagai A, K, G, S, W dengan kredensial benar. | Masuk ke `/dashboard`; nama dan peran benar; menu sesuai peran. | |
| UM-03 | Muat ulang halaman setelah masuk, lalu klik keluar. | Sesi bertahan setelah muat ulang; setelah keluar, rute terlindungi kembali ke `/login`. | |
| UM-04 | Buka `/akun`, ubah nama, simpan. | Nama tersimpan dan tampil di header/dashboard; peran tidak dapat diubah dari UI. | |
| UM-05 | Buka `/lupa-kata-sandi`, kirim email akun uji; buka tautan pemulihan. | Pesan tidak mengungkap status email; halaman `/kata-sandi` meminta kata sandi ≥8 karakter dan konfirmasi sama. | |
| UM-06 | Tanpa login, buka `/dashboard`, `/sekolah`, `/absensi`, `/asesmen`. | Dialihkan ke `/login`; tidak ada data yang tampil. | |
| UM-07 | Buka aplikasi produksi dan periksa panel login. | **Tidak** ada panel "Mode demo aktif" dan tidak ada akun sintetis `admin@sdn03.sch.id` dkk. | |
| UM-08 | Ulangi satu alur utama pada viewport 390×844 dan dengan keyboard saja. | Tidak ada gulir horizontal; fokus terlihat; label formulir terbaca pembaca layar; dialog konfirmasi dapat ditutup dengan Escape. | |
| UM-09 | Buka `/notifikasi` sebagai A, K, G, S, W. | Hanya notifikasi milik akun sendiri, 25 baris per halaman; "Tandai sudah dibaca" bertahan setelah muat ulang. | |
| UM-10 | Putuskan koneksi saat menandai notifikasi, lalu ulangi. | Notifikasi tidak hilang; galat menyebut judulnya; percobaan ulang berhasil. | |
| UM-11 | S atau W buka `/kebiasaan`, simpan catatan hari ini; G validasi. | Catatan tersimpan per tanggal; status berpindah dari "Menunggu validasi guru" ke "Tervalidasi". | |
| UM-12 | W buka `/laporan-ketidakhadiran`, kirim laporan sakit/izin; G tinjau dan konfirmasi. | Laporan tersimpan dan tampil ke wali; guru kelas dapat mengonfirmasi dengan catatan; tanggal mendatang ditolak. | |

UAT dengan akun sekolah masih terbuka. Cocokkan versi migrasi dan revisi frontend pada lingkungan pengujian dengan [status proyek](PROJECT_STATUS.md) sebelum mengisi hasil di checklist.

### UM-13 Verifikasi dua langkah (TOTP)

Gunakan akun guru sintetis khusus tanpa faktor aktif. Sebelum mulai, pastikan **MFA TOTP** sudah aktif di Supabase Auth pada target yang tercatat. Siapkan aplikasi autentikator uji. Jika prasyarat belum tersedia, catat B (terblokir) di checklist.

1. Masuk dengan akun uji. Buka **Keamanan dan akses** di `/akun`, pilih **Aktifkan verifikasi dua langkah**, pindai QR dengan autentikator uji, lalu isi **Kode 6 angka** dan pilih **Konfirmasi dan aktifkan**. Kartu menampilkan **Aktif sejak**.
2. Keluar dan masuk kembali dengan kata sandi. Layar **Verifikasi dua langkah** muncul sebelum dasbor, tanpa data sekolah apa pun. Isi kode terbaru dan pilih **Verifikasi**. Dasbor terbuka normal sesudahnya. Bila muncul galat izin padahal kodenya benar, hentikan rilis dan laporkan ke agen.
3. Kembali ke `/akun`, pilih **Matikan verifikasi dua langkah** lalu **Ya, matikan**. Pastikan tombol aktivasi kembali. Keluar lalu masuk kembali dan pastikan dasbor terbuka tanpa tantangan. Setelah pemeriksaan, keluar dari akun uji dan hapus entri dari autentikator. Jika faktor gagal dimatikan, simpan entri itu, minta operator darurat menghapus faktornya di Supabase, dan catat penghalangnya.

Catat ID kandidat, alias akun, perangkat, dan hasil tiap tahap. Jangan simpan QR, rahasia TOTP, kode sekali pakai, atau kredensial dalam bukti. Hasil ini mencakup alur Auth dan gerbang aplikasi. Catat verifikasi akses data per peran pada skenario keamanan yang terkait.

## 4. Akun pending (P)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| PD-01 | Masuk sebagai P, buka `/dashboard` dan `/akun`. | Profil tampil dengan pesan "Menunggu penetapan peran"; P dapat mengubah nama sendiri. | |
| PD-02 | Buka `/pengumuman` dan `/sekolah` langsung lewat URL. | Ditolak dengan pesan peran belum ditetapkan; tidak ada pengumuman atau data master yang tampil. | |

## 5. Administrator (A)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| AD-01 | `/sekolah` → Identitas sekolah: isi nama/alamat/NPSN (8 digit) lalu simpan. | Data tersimpan; NPSN salah ditolak; tidak ada nilai default palsu. | |
| AD-02 | `/sekolah` → Tahun ajaran: buat tahun, aktifkan; buat semester di dalam rentangnya. | Aktivasi meminta konfirmasi; hanya satu tahun aktif; tanggal semester di luar rentang ditolak. | |
| AD-03 | `/sekolah` → Mata pelajaran dan Kelas: buat kode/nama; kelas tingkat 1–6, kapasitas 1–100. | Data tersimpan; kode/nilai di luar batas ditolak. | |
| AD-04 | `/sekolah/teachers` dan `/sekolah/students`: catat G dan S dengan kode internal. | Data tersimpan; tidak ada kolom akun/peran/NIP/NISN; mencoba mengisi `profile_id` tidak tersedia di UI. | |
| AD-05 | `/sekolah/class_enrollments`: masukkan S dan siswa kedua ke kelas; coba tambah S ke kelas lain pada tahun yang sama. | Keanggotaan aktif tersimpan; keanggotaan ganda ditolak; kapasitas terlampaui ditolak. | |
| AD-06 | `/sekolah/teacher_assignments`: tugaskan G ke kelas dan mata pelajaran. | Penugasan tersimpan; G hanya dapat membaca siswa kelas itu setelah akun tertaut. | |
| AD-07 | `/pengumuman`: buat draf, terbitkan, arsipkan; buka sebagai G/S/W. | Draf/arsip hanya terlihat A/K; pembaca hanya melihat yang terbit; isi dirender sebagai teks biasa. | |
| AD-08 | `/tautan-akun`: tautkan profil G dan S ke akun, lalu tautkan W ke S. | Setelah tautan aktif, G dapat membaca siswa kelasnya, S melihat profil sendiri, dan W melihat anaknya di portal. | |
| AD-09 | `/jadwal`: tambah jadwal; ubah satu jadwal. | Jadwal tersimpan dan tampil untuk peran pembaca; konflik validasi ditolak. | |
| AD-10 | Minta G mengusulkan perubahan jadwal, lalu buka `/jadwal` sebagai A. | Satu usulan menunggu per jadwal; A dapat menyetujui/menerapkan atau menolak dengan alasan; G tidak dapat mengubah langsung. | |
| AD-11 | `/absensi`: buka sesi dan rekap; periksa tombol isi/simpan. | A hanya membaca; rekap/CSV mengikuti data tersimpan; tidak ada tombol mengisi status. | |
| AD-12 | `/jurnal`, `/modul-ajar`, `/materi`, `/tugas`, `/asesmen`. | A dapat membaca data yang diizinkan RLS; tidak ada tombol membuat/menyetujui kecuali yang memang tersedia; tidak dapat menulis absensi. | |
| AD-13 | Buka `/supervisi` dan `/ruang-orang-tua`. | Menu tidak tampil untuk A; akses URL langsung ditolak. | |
| AD-14 | Dari lonceng administrator atau `/akun-sekolah`, buka **Verifikasi** untuk P-AKT. Pilih Kepala Sekolah, centang pemeriksaan identitas, dan pilih **Identitas cocok, lanjut ke langkah 2**. Periksa status P-AKT sebelum melanjutkan. Centang persetujuan aktivasi dan pilih **Aktifkan akun**. Masuk kembali sebagai P-AKT. | Setelah pencocokan, P-AKT masih berstatus menunggu. Setelah aktivasi, pesan berhasil tampil, akun keluar dari daftar tunggu, dan P-AKT masuk dengan peran Kepala Sekolah tanpa penautan registri. Akun P tetap tersedia untuk skenario akun menunggu. | |

## 6. Kepala sekolah (K)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| KS-01 | Buka `/sekolah` dan seluruh tab data master. | K membaca semua tab; tidak ada tombol tambah/ubah yang berhasil (form tidak tersedia atau ditolak RLS). | |
| KS-02 | `/pengumuman`: buat, ubah, terbitkan, arsipkan. | K dapat mengelola pengumuman seperti A; tidak mendapat akses menyeluruh ke semua profil. | |
| KS-03 | `/sekolah/teachers` dan `/sekolah/students`. | K membaca registri; tidak dapat mencatat/mengubah. | |
| KS-04 | `/absensi`: buka sesi, riwayat koreksi, rekap tanggal, riwayat impor. | K membaca; tidak ada tombol mengisi/mengimpor; siswa hanya melihat catatan sendiri (uji dengan S). | |
| KS-05 | `/jurnal`: buka daftar jurnal G. | K membaca jurnal guru; tidak dapat membuat/mengedit. | |
| KS-06 | `/modul-ajar`: minta G mengirim modul, lalu setujui atau kembalikan dengan alasan ≥5 karakter. | Status berubah dan tercatat; alasan wajib saat mengembalikan; K tidak dapat membuat modul. | |
| KS-07 | `/supervisi`: buat supervisi untuk G, isi tahapan, unggah bukti PDF/JPG/PNG ≤10 MB. | Supervisi tersimpan; bukti terunggah; laporan dapat dibuka. | |
| KS-08 | `/jadwal`: periksa usulan G. | K hanya membaca; keputusan usulan adalah kewenangan A. | |
| KS-09 | Buka `/tautan-akun`. | Ditolak; hanya administrator yang dapat menautkan akun. | |

## 7. Guru (G)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| GR-01 | `/absensi`: buat sesi untuk kelas yang ditugaskan hari ini. | Sesi hari ini dibuat dengan seluruh status "Belum diisi"; sesi lampau tidak tersedia; satu sesi per kelas per hari. | |
| GR-02 | Isi Hadir/Sakit/Izin/Alpa lalu simpan; ubah status yang sudah terisi. | Simpan batch berhasil; koreksi tanpa alasan 5–300 karakter ditolak; riwayat mencatat status lama/baru. | |
| GR-03 | Buka sesi yang sama di dua tab, simpan dari tab lama. | Konflik revisi terdeteksi; UI meminta muat ulang; tidak ada penimpaan diam-diam. | |
| GR-04 | Unduh template XLSX, isi status, unggah, periksa preview, konfirmasi. | Preview wajib; kode asing/ganda, status salah, atau koreksi tanpa alasan memblokir seluruh impor; status kosong tidak mengubah catatan. | |
| GR-05 | Ulangi impor yang sama setelah respons tidak pasti. | Request ID sama mengembalikan hasil sebelumnya; tidak ada duplikasi; riwayat impor bertambah sesuai aturan. | |
| GR-06 | `/absensi`: gunakan kelas sintetis dalam penugasan G dengan siswa berkode `002` dan dua sesi yang sudah tersedia pada hari pertama dan terakhir dari rentang 31 hari. Siapkan satu Hadir dan satu status kosong tanpa sesi di antara keduanya. Tampilkan rekap, bandingkan dengan CSV dan XLSX, lalu tambah satu hari pada akhir rentang dan tampilkan kembali. | Pada 31 hari, dua sesi terlihat dan baris sintetis menunjukkan Hadir 1, Belum diisi 1, Alpa 0, dan Catatan terlihat 2. Tabel dan ekspor cocok, kode `002` tetap utuh, dan hasil mengikuti cakupan akses. Pada 32 hari, pesan batas rentang tampil dan kedua ekspor tidak tersedia. | |
| GR-07 | `/jurnal`: buat jurnal hari ini untuk penugasan aktif. | Jurnal tersimpan dengan nama guru/kelas/mapel tersalin server; jurnal tersimpan tidak dapat diedit/dihapus; guru lain tidak melihatnya. | |
| GR-08 | `/modul-ajar`: buat modul, simpan draf, kirim ke K. | Draf dapat diubah; setelah dikirim menunggu keputusan; G tidak dapat menyetujui modul sendiri. | |
| GR-09 | `/materi`: buat materi draf lalu terbitkan. | S hanya melihat materi terbit setelah terbit; draf tidak terlihat siswa/wali. | |
| GR-10 | `/tugas`: buat tugas, lalu periksa jawaban S dan beri umpan balik. | G hanya melihat jawaban tugas miliknya; umpan balik draf tidak terlihat siswa sampai terbit; G tidak melihat jawaban tugas guru lain. | |
| GR-11 | `/asesmen`: buat asesmen draf, isi nilai, terbitkan; koreksi nilai yang sudah terbit. | Nilai maksimum per asesmen tersimpan; publikasi manual; koreksi memerlukan alasan dan tercatat; tidak ada perhitungan rapor otomatis. | |
| GR-12 | `/jadwal`: usulkan perubahan jadwal. | Usulan tersimpan sebagai pending dan tidak mengubah jadwal sampai A menyetujui; satu pending per jadwal. | |
| GR-13 | `/supervisi`: buka supervisi yang ditujukan kepada G. | G melihat data yang relevan; G tidak dapat membuka supervisi guru lain. | |
| GR-14 | Buka `/sekolah/teachers` dan `/sekolah/students`. | G hanya melihat profil guru sendiri dan siswa pada kelas penugasannya; siswa di luar penugasan tidak tampil. | |
| GR-15 | Buka `/tautan-akun` dan coba ubah pengumuman. | Keduanya ditolak; navigasi pengelolaan tidak tampil. | |

### GR-16 Sinkronisasi absensi offline

Gunakan target yang tercatat di checklist, akun guru sintetis dengan penugasan aktif, dan satu sesi yang dapat dibuka dari dua perangkat. Gunakan dua catatan siswa sintetis agar uji sinkronisasi dan uji konflik terpisah.

1. Pada perangkat A, buka sesi di `/absensi` saat online. Putuskan koneksi, ubah satu status, lalu simpan. Pastikan bagian **Absensi di perangkat ini** menunjukkan **Belum tersinkron**. Sambungkan kembali A dan tunggu entri uji hilang dari antrean. Muat ulang sesi dan periksa bahwa status yang dipilih tersimpan.
2. Buka sesi yang sama pada A dan B saat keduanya online. Putuskan koneksi A, ubah status pada catatan kedua, lalu simpan ke antrean. Saat A masih offline, simpan status berbeda pada catatan yang sama dari B. Pilih status A dan B yang berbeda satu sama lain dan berbeda dari status awal. Isi alasan jika aplikasi meminta koreksi.
3. Sambungkan kembali A. Pastikan antrean menampilkan **Konflik: data sudah diubah di perangkat lain**. Pilih **Muat ulang absensi** pada panel sesi dan pastikan status terakhir dari B tetap tampil. Pilih **Buang antrean** dan konfirmasi setelah bukti dicatat. Periksa bahwa entri hilang dari perangkat A.

Catat ID kandidat, alias akun, perangkat, dan hasil tiap tahap. Gunakan status dan penanda sintetis dalam bukti.

## 8. Siswa (S)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| SW-01 | `/akun` dan `/sekolah/students`. | S melihat profil sendiri; tidak melihat siswa lain. | |
| SW-02 | `/absensi`: buka catatan kehadiran. | Hanya catatan S; alasan koreksi staf tidak terlihat; S tidak dapat mengisi status. | |
| SW-03 | `/absensi`: tampilkan rekap satu kelas/rentang. | Hasil hanya berisi catatan S; tidak ada data siswa lain. | |
| SW-04 | `/materi`: buka materi terbit. | Materi terbit terbaca; draf tidak tampil; tautan pengelolaan tidak ada. | |
| SW-05 | `/tugas`: buka tugas terbit dan kirim jawaban sebelum tenggat. | Jawaban tersimpan; S tidak melihat jawaban siswa lain; setelah tenggat perilaku sesuai UI (tidak mengubah data orang lain). | |
| SW-06 | `/asesmen`: buka hasil asesmen. | Hanya asesmen terbit milik S; draf dan hasil siswa lain tidak tampil; alasan koreksi staf tidak terbuka. | |
| SW-07 | `/jadwal` dan `/pengumuman`. | Membaca jadwal dan pengumuman terbit; tidak ada tombol mengelola. | |
| SW-08 | Buka `/jurnal`, `/modul-ajar`, `/supervisi`, `/tautan-akun`. | Ditolak atau tidak tersedia; tidak ada data guru/staf yang bocor. | |

## 9. Wali (W)

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| WL-01 | `/ruang-orang-tua`: buka portal kehadiran. | Hanya anak yang tertaut dan masih aktif; maksimal 30 catatan terbaru; anak yang tidak tertaut tidak tampil. | |
| WL-02 | Setelah relasi W–S dinonaktifkan oleh A, muat ulang portal. | Anak tersebut tidak lagi tampil pada permintaan berikutnya. | |
| WL-03 | `/pengumuman` dan `/jadwal`. | W membaca pengumuman terbit dan jadwal; tidak ada tombol mengelola. | |
| WL-04 | `/materi` dan `/tugas`: buka materi terbit dan umpan balik tugas anak. | Hanya data anak tertaut yang terbit; draf, jawaban siswa lain, dan data anak lain tidak tampil. | |
| WL-05 | `/asesmen`: buka hasil asesmen anak. | Hanya asesmen terbit milik anak tertaut; hasil siswa lain tidak tampil. | |
| WL-06 | Buka `/absensi`, `/sekolah/teachers`, `/sekolah/students`, `/jurnal`, `/tautan-akun` lewat URL langsung. | Ditolak; tidak ada data registri, absensi mentah, jurnal, atau tautan akun yang tampil. | |

## 10. Pemeriksaan keamanan lintas peran

| ID | Langkah | Hasil diharapkan | Hasil |
|----|---------|------------------|-------|
| SEC-01 | Untuk tiap peran, buka rute yang diizinkan lalu buka langsung rute yang dibatasi dalam sesi akun yang sama. Gunakan pasangan di bawah. | Rute pertama menampilkan halaman yang sesuai. Rute kedua menunjukkan pembatasan peran tanpa menampilkan data modul. Jika sesi habis dan aplikasi kembali ke login, masuk kembali lalu ulangi skenario. | |
| SEC-02 | Sebagai G, coba akses data siswa di kelas yang tidak ditugaskan (cari lewat UI atau panggilan Data API dengan sesi G). | Tidak ada baris yang dikembalikan; penolakan berasal dari database. | |
| SEC-03 | Sebagai G, unggah bukti supervisi; sebagai G lain, coba unduh URL bukti tersebut. | Unduhan ditolak; bucket tetap privat. | |
| SEC-04 | Jalankan `npm run check:supabase` dari repo dengan `.env.local` yang menunjuk target pada tabel **Kandidat pengujian** di checklist. | Endpoint pengaturan Auth merespons. Pemeriksaan anonim ditolak pada tabel yang diperiksa dan RPC `dashboard_overview`. Pemeriksaan tabel tidak membaca baris data. | |
| SEC-05 | Periksa permintaan jaringan saat login/ubah profil. | Tidak ada secret/service role key di bundle atau permintaan; peran tidak dikirim sebagai metadata yang dapat diubah pengguna. | |

### Pasangan rute SEC-01

| Akun | Rute yang diizinkan | Rute yang dibatasi |
| --- | --- | --- |
| A | `/tautan-akun` | `/ruang-orang-tua` |
| K | `/absensi` | `/tautan-akun` |
| G | `/absensi` | `/tautan-akun` |
| S | `/absensi` | `/jurnal` |
| W | `/ruang-orang-tua` | `/absensi` |

Catat alias peran, rute, perangkat, dan hasil yang terlihat. Jika UI tidak mengirim permintaan data modul, catat sebagai hasil pembatasan UI. Gunakan SEC-02 untuk bukti pembatasan data per penugasan.

## 11. Setelah UAT

1. Isi seluruh kolom Hasil; kumpulkan kegagalan ke bagian "Permintaan Lintas AI" di `docs/AI_COORDINATION.md` dengan modul dan langkah yang gagal.
2. Jangan memperbaiki kode/migration saat sesi UAT; perbaikan dilakukan pemilik modul.
3. Perbarui `README.md` hanya setelah hasil UAT diverifikasi; status "sudah diuji akun sekolah" tidak boleh diklaim sebelum seluruh [skenario kritis](UAT_CHECKLIST.md#skenario-kritis-sebelum-5-januari) Lulus.
