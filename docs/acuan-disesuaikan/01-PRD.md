# PRD SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: [PRD v1.0](../references/PRD_SI_STIR_HEBAT_v1_0.md). Arti status ada di [README](README.md#cara-membaca-status). Kriteria terima per alur ada di [PRD operasional](../PRD_OPERASIONAL.md).

## Yang berubah dari PRD v1.0

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 3.1 | Kepala sekolah mengelola akun dan data master bersama admin | Kepala sekolah membaca data master. Perubahan dan akun dipegang admin | D31 no. 23, [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| 5.3 | Admin atau kepala sekolah memverifikasi dokumen | Hanya kepala sekolah | D31 no. 23, [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| 5.6 | Wali bisa menghubungi kepala sekolah | Pesan hanya antara wali dan guru | D31 no. 23, [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| 5.5 | Bintang, streak, achievement | Tidak ada peringkat atau hukuman. Bintang dan streak belum dibuat | D6 |
| 6.1 | Login NISN, NIP, atau ID internal | Email dan kata sandi | D10 |
| 6.2 | Pendaftaran mandiri tidak tersedia | Tersedia dengan aktivasi admin, ditutup selama fase guru | D9, D19 |
| 6.2 | Sandi dipulihkan admin | Tautan lewat email | D10, D18 |
| 9.3, 9.4 | Palet dan huruf awal | Palet "pop" dan Poppins | Arah warna D8, rinciannya di [02-UI-UX.md](02-UI-UX.md) |
| 10 | Next.js, monorepo, Zod, Vercel | React + Vite + Supabase, Cloudflare Workers | D4, D15 |
| 12 | Google Drive, WhatsApp Business | Tidak dikerjakan | D31 no. 32 |

# 1. Ringkasan eksekutif

SI STIR HEBAT adalah sistem informasi sekolah berbasis web untuk SDN 03 Wonosari, Boalemo, Gorontalo. Penggunanya lima: administrator, kepala sekolah, guru, murid, dan orang tua/wali. Setiap orang memakai akun sendiri dan hanya melihat data yang menjadi haknya.

Visi dan latar belakang PRD v1.0 tidak berubah. Sembilan tujuan produk (bagian 1.4) juga tetap, dengan dua catatan:

- "Menghasilkan laporan sekolah secara otomatis" saat ini berarti ekspor per modul, bukan rapor atau laporan gabungan.
- "Memantau tujuh kebiasaan" dijalankan dengan pembagian tugas: wali mengisi, guru memvalidasi, murid membaca.

# 2. Ruang lingkup produk

## 2.1 Modul dalam cakupan

| No. | Modul | Status | Halaman | Keterangan |
| --- | --- | --- | --- | --- |
| 1 | Dashboard | Ada | `/dashboard` | Isi berbeda untuk tiap peran |
| 2 | Manajemen pengguna | Berubah | `/akun-sekolah`, `/tautan-akun` | Aktivasi, penetapan peran, penautan. Akun belum bisa dibuat atau dinonaktifkan dari aplikasi |
| 3 | Master data sekolah | Ada | `/sekolah` | Identitas, tahun ajaran, semester, mapel, kelas, guru, siswa, anggota kelas, penugasan |
| 4 | Supervisi akademik | Berubah | `/supervisi` | Empat tahap, instrumen masih tetap (tiga aspek) |
| 5 | Administrasi guru | Berubah | `/modul-ajar`, `/dokumen`, `/jurnal` | Tanpa periode dan tenggat pengumpulan |
| 6 | Kehadiran | Ada | `/absensi`, `/absensi-guru`, `/laporan-ketidakhadiran` | |
| 7 | 7 Kebiasaan Anak Indonesia Hebat | Ada | `/kebiasaan` | Tanpa bintang dan streak |
| 8 | Ruang Orang Tua | Ada | `/ruang-orang-tua`, `/komunikasi` | Pesan hanya antara guru dan wali |
| 9 | Akademik | Ada | `/asesmen` | Skema nilai resmi menunggu sekolah |
| 10 | Ruang belajar siswa | Ada | `/jadwal`, `/materi`, `/tugas` | Jawaban murid berupa teks |
| 11 | Notifikasi | Ada | `/notifikasi` | Hanya di dalam aplikasi |
| 12 | Laporan | Berubah | Tombol ekspor di tiap modul | Tidak ada halaman laporan terpusat |
| 13 | Integrasi eksternal | Berubah | | Excel dan tautan WhatsApp saja |
| 14 | Keamanan dan audit | Ada | `/audit`, `/akun` | |
| 15 | Backup dan pemulihan | Berubah | | Dijalankan pemilik dari luar aplikasi (D17) |

Tambahan yang tidak ada di PRD v1.0: pengajuan perubahan data murid (`/perubahan-data`) dan permintaan penghapusan data (`/penghapusan-data`).

## 2.2 Di luar cakupan

Daftar PRD v1.0 tetap berlaku: aplikasi native, WhatsApp Business API, banyak sekolah, pembayaran, integrasi semua platform pendidikan, dan penilaian otomatis oleh AI. Ditambah Google Drive (D31 no. 32). Aplikasi tetap bisa dipasang di layar utama HP sebagai PWA.

# 3. Target pengguna dan hak akses

## 3.1 Peran pengguna

| Peran (nama di database) | Tugas utama | Batas yang perlu diingat |
| --- | --- | --- |
| Administrator (`administrator`) | Akun, data master, jadwal, pengumuman, penautan wali dan anak | Bukan penyetuju akademik. Tidak membaca supervisi dan percakapan |
| Kepala sekolah (`principal`) | Supervisi, keputusan modul ajar dan dokumen, koreksi absensi guru, keputusan penghapusan data | Data master hanya dibaca |
| Guru (`teacher`) | Absensi, jurnal, modul ajar, materi, tugas, nilai, validasi kebiasaan, laporan wali | Hanya kelas dan mapel yang ditugaskan |
| Murid (`student`) | Jadwal, materi, tugas, nilai terbit, kehadiran diri, pengajuan perubahan data | Hanya datanya sendiri |
| Orang tua/wali (`parent`) | Kehadiran dan nilai anak, 7 Kebiasaan, lapor tidak masuk, pesan ke guru | Hanya anak yang hubungannya sudah diverifikasi |

Akun yang baru mendaftar berstatus `pending` dan belum bisa membuka layanan sekolah.

Ada dua administrator, operator sekolah dan kepala sekolah (D22, D39). Kepala sekolah memakai dua akun dengan email berbeda karena satu akun hanya memegang satu peran.

## 3.2 Prinsip hak akses

| Prinsip | Status | Keterangan |
| --- | --- | --- |
| Identitas unik per akun | Ada | |
| Hak akses dari peran dan penugasan | Ada | Ditegakkan di database, bukan hanya di menu |
| Guru sebatas kelas dan mapelnya | Ada | |
| Murid hanya datanya sendiri | Ada | |
| Wali hanya anak yang terverifikasi | Ada | Dasar verifikasi: Kartu Keluarga atau akta kelahiran (D26) |
| Admin dan kepala sekolah "akses penuh" | Berubah | Kewenangannya dipisah, lihat [04-RBAC.md](04-RBAC.md) |
| Operator teknis berizin khusus | Berubah | Bukan peran di aplikasi. Backup dan restore dikerjakan dari luar aplikasi oleh pemilik |
| Aktivitas penting masuk audit log | Ada | |

# 4. Master data sekolah

## 4.1 Identitas sekolah

| Informasi | Nilai |
| --- | --- |
| Nama | SDN 03 Wonosari |
| NPSN | 40500185 |
| Alamat | Jln Lingkar, Makmur, Wonosari, Boalemo, Gorontalo |

Nama, NPSN, alamat, dan nomor WhatsApp disimpan di `school_settings` dan diubah admin di `/sekolah`. Kolom logo, email, dan nama kepala sekolah belum ada. Identitas resmi untuk kop laporan **menunggu sekolah**.

## 4.2 Data guru awal

Penugasan guru kelas 1-6 mengikuti PRD bagian 4.2 dengan ejaan nama yang sudah dibetulkan (D41). Guru PABP, PJOK, dan Bahasa Inggris **menunggu sekolah**.

Menurut [GO_LIVE](../GO_LIVE_2027-01.md) per 30 Desember, yang sudah diisi di produksi adalah identitas sekolah, tahun ajaran, semester, delapan mata pelajaran, dan Kelas 1-6. Data guru, penugasan, dan jadwal belum diisi.

## 4.3 Pengelolaan kelas

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Kelas 1-6 per tahun ajaran | Ada | |
| Semester | Ada | |
| Penugasan guru mata pelajaran | Ada | Guru, kelas, dan mapel |
| Penanda wali kelas | Belum ada | Sudah diputuskan (D31 no. 25), dikerjakan setelah wali aktif |
| Riwayat perpindahan kelas | Ada | Keanggotaan lama dinonaktifkan, tidak dihapus |
| Kenaikan kelas massal | Belum ada | Admin memindahkan satu per satu |

## 4.4 Hubungan orang tua dan siswa

Semua ketentuan **Ada**: banyak wali per anak, banyak anak per wali, verifikasi admin di `/tautan-akun`, dan riwayat di `account_relationship_events`. Salinan Kartu Keluarga tidak disimpan di aplikasi (D26).

## 4.5 Import data

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Formulir manual | Ada | Hanya admin |
| Impor Excel absensi siswa | Ada | Validasi, pratinjau, konfirmasi |
| Impor Excel guru, siswa, kelas | Belum ada | Data master baru bisa diekspor ke CSV |
| Impor akun massal | Berubah | Skrip `scripts/buat-akun.mjs` dari CSV, dijalankan pemilik. Lihat [BUAT_AKUN_MASSAL.md](../BUAT_AKUN_MASSAL.md) |

# 5. Persyaratan fungsional

## 5.1 Dashboard

| Peran | Yang tampil sekarang |
| --- | --- |
| Admin | Jumlah siswa, guru, dan kelas aktif, pencarian layanan, pintasan ke semua layanan admin |
| Kepala sekolah | Ringkasan sekolah, ajakan ke supervisi dan modul ajar yang perlu ditinjau, pemantauan |
| Guru | Kegiatan mengajar, ajakan absensi dan jurnal, kegiatan kelas, komunikasi keluarga |
| Murid | Ajakan ke tugas dan materi, keseharian, pengingat 7 Kebiasaan, kabar |
| Orang tua | Ajakan melapor izin dan membuka Ruang Orang Tua, kabar, tautan WhatsApp sekolah |

Semua peran melihat pengumuman terbaru dan bisa menyimpan pintasan di perangkatnya. Grafik progres supervisi, kelengkapan administrasi, dan kebiasaan pada dashboard kepala sekolah **Belum ada**.

## 5.2 Supervisi akademik

| Tahap | Yang tersedia |
| --- | --- |
| 1. Pra-Observasi | Guru, jadwal, fokus observasi |
| 2. Observasi | Skor 1-4 untuk tiga aspek (perencanaan, pelaksanaan, asesmen) dan catatan |
| 3. Pasca-Observasi | Refleksi dan rekomendasi |
| 4. Tindak Lanjut | Rencana, target tanggal, status (direncanakan, berjalan, selesai), bukti berkas |

Skala skor tetap: 1 Perlu pembinaan intensif, 2 Mulai berkembang, 3 Berkembang sesuai harapan, 4 Sangat baik.

| Aturan | Status | Keterangan |
| --- | --- | --- |
| Satu sesi satu guru, empat tahap | Ada | Tahap hanya bisa maju |
| Draf tidak terlihat guru | Ada | |
| Guru melihat hasil setelah terbit | Ada | Nantinya terbit dua tahap: observasi dulu, tindak lanjut menyusul (D31 no. 21, Belum ada) |
| Riwayat dan audit | Ada | Terkunci setelah terbit |
| Indikator bisa dikembangkan | Menunggu sekolah | Instrumen resmi (D30) |
| Autosave | Ada | Di tahap Observasi. Tahap lain disimpan dengan tombol |

## 5.3 Administrasi guru

Administrasi guru terbagi dua: **modul ajar** (teks, ditulis di aplikasi) dan **dokumen** (berkas).

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Unggah berkas | Ada, sebagian | PDF, JPG, PNG, DOCX, XLSX, maksimal 10 MiB. PPTX diminta PRD tetapi ditolak di dokumen, hanya diterima untuk materi kelas |
| Status dokumen | Berubah | Draf, Diajukan, Disetujui, Perlu revisi, ditambah Diarsipkan |
| Catatan pemeriksa, riwayat versi | Ada | `document_reviews`, `document_versions` |
| Verifikasi | Berubah | Hanya kepala sekolah (D31 no. 23) |
| Notifikasi perubahan status | Ada | |
| Kategori fleksibel | Ada | `document_categories` |
| Periode dan tenggat pengumpulan | Menunggu sekolah | Daftar dokumen wajib (D30) |

## 5.4 Kehadiran

### A. Absensi guru

Absen masuk dan keluar dari akun sendiri, riwayat, dan rekap: **Ada**. Koreksi diajukan guru dan diputuskan kepala sekolah: **Ada**. Catatan wajib saat menolak koreksi: **Belum ada** (D31 no. 31). Lokasi dan foto: **Menunggu sekolah**, karena PRD mensyaratkan keputusan sekolah lebih dulu.

### B. Absensi siswa

Pengisian massal per kelas dan tanggal, koreksi, riwayat, dan rekap: **Ada**. Statusnya Hadir, Sakit, Izin, dan Alpa. Tanda kosong berarti belum diisi dan tidak dihitung Alpa. Status Terlambat dan Dispensasi belum ada. Perlu tidaknya **menunggu sekolah**.

### C. Laporan orang tua

**Ada.** Wali memilih Sakit atau Izin dan boleh melampirkan berkas sampai 5 MiB. Guru mengonfirmasi atau menolak, baru status absensi terisi (D7). Izin untuk tanggal mendatang (sampai 7 hari) dan pemberitahuan saat Alpa **Belum ada** (D31 no. 30).

### D. Mode offline

**Ada, terbatas pada absensi siswa.** Tanda kehadiran disimpan di perangkat, diberi tanda belum terkirim, lalu dikirim saat koneksi kembali. Konflik ditampilkan untuk dipilih guru. Halamannya harus pernah dibuka saat ada koneksi.

## 5.5 Tujuh Kebiasaan

Ketujuh kebiasaan sama dengan PRD v1.0.

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Checklist harian dan catatan wali | Ada | |
| Validasi guru | Ada | Akan menjadi mingguan, isi mundur paling lama 7 hari (D31 no. 29, Belum ada) |
| Rekap mingguan | Ada | |
| Kosong dibedakan dari tidak dilakukan | Ada | |
| Tanpa hukuman, tanpa membandingkan murid | Ada | |
| Grafik, bintang, streak, achievement | Belum ada | Bila dibuat, tidak boleh menjadi peringkat (D6) |

## 5.6 Ruang Orang Tua

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Pesan langsung | Berubah | Wali dengan guru yang mengajar anaknya. Kepala sekolah tidak ikut percakapan (D31 no. 23) |
| Lampiran pesan | Belum ada | Pesan berupa teks. Lampiran tersedia pada laporan ketidakhadiran |
| Kategori dan sasaran pengumuman | Belum ada | Pengumuman terbit untuk semua |
| Kehadiran, kebiasaan, nilai anak | Ada | |
| Tautan WhatsApp sekolah | Ada | Muncul bila admin mengisi nomornya |
| Jam layanan pesan | Belum ada | D31 no. 32 |

## 5.7 Akademik dan penilaian

Jenis penilaian (formatif, sumatif, proyek, praktik, karakter), publikasi terkontrol, riwayat perubahan, rekap, grafik nilai terbit, dan ekspor: **Ada**. Bobot, predikat, dan rapor: **Menunggu sekolah**, sementara KKM 75 (D30). Admin dan kepala sekolah masih bisa membaca draf nilai di tingkat database. Penutupannya sudah diputuskan (D31 no. 22) dan **Belum ada**.

## 5.8 Ruang belajar siswa

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Jadwal per kelas dan hari | Ada | Admin mengatur, guru mengusulkan |
| Materi dengan berkas | Ada | |
| Tugas, instruksi, tenggat, lampiran guru | Ada | |
| Jawaban murid | Berubah | Teks, satu kali, sebelum tenggat. Kirim ulang dan tanda terlambat sudah diputuskan (D31 no. 28, Belum ada) |
| Lampiran dari murid | Belum ada | |
| Umpan balik dan status pengumpulan | Ada | |

## 5.9 Notifikasi

Pusat notifikasi, status dibaca, dan prioritas: **Ada**. Pemicunya pengumuman, laporan ketidakhadiran, supervisi, asesmen, dokumen, modul ajar, pesan, materi dan tugas, absensi guru, jadwal, akun, kebiasaan, dan penghapusan data. Pengingat terjadwal **Belum ada** di branch ini (D29). Pengaturan preferensi per pengguna **Belum ada**.

## 5.10 Laporan

| Laporan | Format | Siapa |
| --- | --- | --- |
| Absensi siswa | CSV, XLSX | Admin, kepala sekolah, guru, dan murid untuk catatannya sendiri |
| Asesmen dan nilai | CSV, XLSX, PDF | Semua peran sesuai hak baca. Murid dan wali hanya nilai yang sudah terbit |
| Jurnal mengajar | CSV | Staf |
| Supervisi | CSV | Kepala sekolah |
| Data master | CSV, per halaman | Sesuai hak baca |

Ekspor untuk dokumen, 7 Kebiasaan, dan laporan wali **Belum ada**. Syarat PRD bahwa setiap ekspor memuat identitas sekolah, periode, tanggal, pembuat, dan cakupan baru terpenuhi sebagian: hanya PDF asesmen yang memuat identitas, periode, dan cakupan, dan belum ada ekspor yang mencantumkan pembuatnya.

## 5.11 Integrasi eksternal

Lihat bagian 12.

# 6. Autentikasi dan keamanan

## 6.1 Login dan identitas

Login memakai email dan kata sandi untuk semua peran (D10). Wali yang belum punya email dibantu membuat email keluarga (D25). Kartu peran di halaman masuk hanya mengubah tampilan, sedangkan hak akses ditentukan akun.

Registri guru dan siswa menyimpan kode, nama, dan status aktif. Kolom kode boleh diisi NIP, NISN, atau kode sekolah, dan harus unik.

## 6.2 Pembuatan dan pemulihan akun

| Kebutuhan | Status | Keterangan |
| --- | --- | --- |
| Pendaftaran mandiri | Berubah | Email diverifikasi, lalu admin memeriksa identitas dan menetapkan peran. Ditutup selama fase guru |
| Akun guru dan kepala sekolah | Berubah | Dibuat pemilik dengan skrip |
| Admin menonaktifkan akun | Belum ada | Yang tersedia: cabut semua sesi, putuskan tautan, nonaktifkan data guru atau siswa |
| Ganti peran akun yang salah | Belum ada | Menyusul sesudah launch (D29) |
| Pemulihan kata sandi | Berubah | Tautan email. Butuh SMTP (D18) |

## 6.3 Manajemen sesi

Logout, keluar otomatis setelah 30 menit tidak aktif, dan pencabutan sesi oleh admin: **Ada**. Verifikasi dua langkah (TOTP) tersedia untuk semua akun dan wajib bagi admin dan kepala sekolah (D24).

## 6.4 Audit log

**Ada** di `/audit` untuk admin dan kepala sekolah. Isinya digabung dari peristiwa tiap modul.

## 6.5 Keamanan teknis

RLS di semua tabel, validasi di database, berkas privat dengan URL sementara, dan larangan service role key di frontend: **Ada**. CAPTCHA (Cloudflare Turnstile) sudah siap di kode tetapi belum dinyalakan.

# 7. Backup, penyimpanan, dan keandalan

| Aspek | Ketentuan sekarang | Dasar |
| --- | --- | --- |
| Backup | Dibuat sendiri dengan `pg_dump`, tidak ada backup otomatis dari Supabase | D17 |
| Target pemulihan | Kehilangan data paling banyak 24 jam, pulih dalam 4 jam | D33 |
| Retensi registri, absensi, nilai, jurnal | Selama terdaftar ditambah 5 tahun ajaran | D5, D32 |
| Retensi audit | 5 tahun | D5 |
| Retensi percakapan dan bukti supervisi | 1 tahun ajaran | D5 |
| Restore | Hanya pemilik atau operator, dengan catatan | [PROSEDUR_RETENSI_OPERATOR.md](../PROSEDUR_RETENSI_OPERATOR.md) |

# 8. Persyaratan nonfungsional

| Aspek | Status | Keterangan |
| --- | --- | --- |
| Mobile-first | Ada | Diuji otomatis pada lebar 390 dan 1280 px |
| Aksesibilitas | Ada, belum terbukti menyeluruh | Target WCAG 2.2 AA, area sentuh 44 px |
| Performa sekitar 3 detik | Belum diukur di sekolah | Perlu diuji dengan HP dan jaringan sekolah |
| Offline | Terbatas | Bagian 5.4 D |
| Waktu | WITA (Asia/Makassar) untuk batas hari sekolah | |

# 9. Persyaratan UI/UX

Prinsip dan karakter tiap peran tetap. Palet, huruf, dan komponen yang berlaku ada di [02-UI-UX.md](02-UI-UX.md).

# 10. Arsitektur teknis

Bagian ini mengganti seluruh bab 10 PRD v1.0 (D4).

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, React Router |
| Gaya | CSS global dengan token, ditambah Tailwind CSS v4 |
| Backend | Supabase: PostgREST dan fungsi database (RPC). Tidak ada server API sendiri |
| Database, Auth, berkas | Supabase PostgreSQL, Auth, Storage |
| Validasi | TypeScript di layar, constraint, trigger, dan RPC di database |
| Hosting | Cloudflare Workers |

Repo berisi satu aplikasi, bukan monorepo. Rinciannya di [06-ARSITEKTUR-SISTEM.md](06-ARSITEKTUR-SISTEM.md).

# 11. Privasi dan tata kelola data

Sepuluh ketentuan PRD v1.0 tetap berlaku. Pelaksanaannya:

- Kebijakan Privasi dan persetujuan harus tayang sebelum wali mendaftar (D27). **Belum ada** di branch ini, menunggu pemilik membaca teksnya.
- Penghapusan data diajukan admin dan diputuskan kepala sekolah di `/penghapusan-data`.
- Pengembangan dan pengujian hanya memakai Data Contoh.

# 12. Integrasi eksternal

| Integrasi | Status | Keterangan |
| --- | --- | --- |
| Excel | Ada, sebagian | Impor absensi siswa, ekspor absensi dan nilai |
| WhatsApp click-to-chat | Ada | Tombol ke nomor sekolah di ruang orang tua |
| Google Drive | Tidak dikerjakan | D31 no. 32 |
| Google Sheets | Belum ada | Tidak dijadwalkan. Berkas CSV dan XLSX bisa dibuka di Google Sheets |
| WhatsApp Business API | Tidak dikerjakan | D31 no. 32 |

# 13. Strategi rilis

| Tahap | Waktu | Isi |
| --- | --- | --- |
| Persiapan | Desember 2026 | Data dasar sekolah, akun, UAT dengan Data Contoh (D40) |
| Fase guru | Mulai 5 Januari 2027 | Administrator, kepala sekolah, guru (D19, D37) |
| Fase wali dan murid | Setelah syarat terpenuhi | Domain, email, Kebijakan Privasi, dan CAPTCHA siap |
| Sesudahnya | Bertahap | [BACKLOG_SETELAH_LAUNCH.md](../BACKLOG_SETELAH_LAUNCH.md) |

Urutan langkahnya di [GO_LIVE_2027-01.md](../GO_LIVE_2027-01.md).

# 14. Pengujian dan kriteria penerimaan

Kriteria PRD v1.0 tetap dipakai dengan dua penyesuaian: pemulihan akun diuji lewat email, dan ekspor diuji pada format yang tersedia di bagian 5.10. Skenario UAT ada di [PANDUAN_UAT.md](../PANDUAN_UAT.md) dan [UAT_CHECKLIST.md](../UAT_CHECKLIST.md). Cakupan tes otomatis ada di [QA_COVERAGE.md](../QA_COVERAGE.md).

# 15. Metrik keberhasilan

Sepuluh indikator PRD v1.0 tetap. Target angka ditentukan bersama sekolah setelah ada data beberapa minggu dari fase guru. Aplikasi belum menghitung metrik ini secara otomatis.

# 16. Roadmap

| Fase PRD | Status |
| --- | --- |
| 1 Foundation, 2 Database, 3 Master data | Ada |
| 4 Supervisi, 5 Administrasi guru, 6 Kehadiran | Ada, dengan batas di bagian 5 |
| 7 Kebiasaan, 8 Ruang Orang Tua, 9 Akademik, 10 Ruang belajar | Ada, dipakai penuh pada fase wali dan murid |
| 11 Notifikasi | Ada, pengingat terjadwal menyusul |
| 12 Pelaporan | Sebagian |
| 13 Integrasi | Excel dan tautan WhatsApp saja |
| 14 Keandalan | Backup dan uji pulih dikerjakan pemilik |
| 15 Pengujian, 16 Peluncuran | Berjalan, lihat [PROJECT_STATUS.md](../PROJECT_STATUS.md) |

# 17. Hal yang masih perlu ditetapkan

| Pertanyaan PRD v1.0 | Jawaban sekarang |
| --- | --- |
| Instrumen supervisi final | Menunggu sekolah (D30) |
| Jadwal dan aturan kehadiran guru | Menunggu sekolah. Status yang tersedia: Hadir, Terlambat, Sakit, Izin, Tidak hadir |
| Aturan keterlambatan siswa | Menunggu sekolah. Status sekarang hanya Hadir, Sakit, Izin, Alpa |
| Dokumen wajib dan periodenya | Menunggu sekolah (D30) |
| Skema penilaian | Menunggu sekolah (D30) |
| Publikasi nilai | Terjawab: guru menerbitkan, murid dan wali hanya melihat yang terbit |
| Guru PJOK dan PAI | Menunggu sekolah (D41) |
| Template impor Excel | Terjawab untuk absensi siswa |
| Akun Google | Tidak diperlukan |
| Penyedia cloud eksternal dan backup | Terjawab: backup sendiri (D17) |
| Retensi dan penghapusan | Terjawab (D5, D32), kecuali konfirmasi arsip yang dikecualikan |
| Batas unggahan | Terjawab: 10 MiB, laporan wali 5 MiB |
| Operator dan prosedur restore | Terjawab (D22, D33) |
| Ketentuan offline | Terjawab: hanya absensi siswa |

# 18. Definisi produk akhir

Definisi dan enam prinsip pengembangan PRD v1.0 tidak berubah. Ukurannya: setiap peran bisa menyelesaikan tugas utamanya dari HP, setiap data penting punya riwayat, dan tidak ada data anak yang terlihat oleh orang yang tidak berhak.
