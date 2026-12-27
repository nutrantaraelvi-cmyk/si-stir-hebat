# Penilaian dampak pelindungan data pribadi

**DRAF untuk ditinjau sekolah.** Disusun agen pada 27 Desember 2026. Belum disahkan kepala sekolah, belum ditinjau petugas pelindungan data pribadi (PPDP), dan bukan nasihat hukum. Tingkat risiko di bagian 4 adalah penilaian awal penyusun, bukan hasil pengukuran.

**Kapan harus selesai.** PP 33/2026 Pasal 121 ayat (1) meminta penilaian ini dilakukan *sebelum* data diproses. Menurut [GO_LIVE_2027-01.md](GO_LIVE_2027-01.md), data sekolah mulai diisi 3-4 Januari. Jadi sekolah sebaiknya meninjau dan mengesahkannya **sebelum langkah 12**, meskipun PP itu baru berlaku 16 Januari 2027.

Susunannya mengikuti isi minimal Pasal 121 ayat (2) huruf a sampai d. Daftar lengkap data, pembaca, dan masa simpannya ada di [CATATAN_PEMROSESAN_DATA.md](CATATAN_PEMROSESAN_DATA.md).

## 1. Mengapa penilaian ini wajib

Pasal 120 ayat (2) menyebut tujuh keadaan berisiko tinggi. Satu saja terpenuhi, penilaian wajib dibuat.

| Keadaan | Berlaku? | Alasan |
| --- | --- | --- |
| a. Keputusan otomatis yang berdampak signifikan | Tidak | Nilai, absensi, dan peran selalu diputuskan orang. KKM hanya menandai |
| b. Data bersifat spesifik | **Ya** | Data anak dan informasi kesehatan termasuk data spesifik (UU 27/2022 Pasal 4 ayat (2)) |
| c. Skala besar | Belum dapat dipastikan | Satu sekolah dasar. Batas "skala besar" belum ditemukan pada pasal yang dibaca |
| d. Evaluasi, penskoran, atau pemantauan sistematis | **Ya** | Nilai, absensi harian, dan 7 Kebiasaan mengikuti murid dari hari ke hari |
| e. Pencocokan atau penggabungan data | Tidak | Data tidak digabung dengan sumber di luar sekolah |
| f. Teknologi baru | Tidak | Aplikasi web dan database biasa, tanpa AI |
| g. Membatasi pelaksanaan hak | Tidak | Hak tetap dapat diminta ke sekolah |

## 2. Kegiatan, tujuan, dan kepentingan sekolah (huruf a)

SI STIR HEBAT dipakai SDN 03 Wonosari untuk mencatat absensi, pembelajaran, penilaian, 7 Kebiasaan, supervisi guru, dan komunikasi dengan keluarga. Penggunanya administrator, kepala sekolah, guru, murid, dan orang tua atau wali.

Kepentingan sekolah: catatan yang rapi dan mudah dicari, orang tua cepat tahu keadaan anaknya, dan guru tidak menyalin data yang sama berkali-kali.

Peluncurannya bertahap. Guru mulai 5 Januari 2027. Wali dan murid menyusul setelah syarat fase 2 terpenuhi.

## 3. Kebutuhan dan proporsionalitas (huruf b)

| Pertanyaan | Penilaian |
| --- | --- |
| Apakah tujuan bisa dicapai tanpa data ini? | Absensi dan nilai tidak. 7 Kebiasaan, percakapan, dan lampiran laporan sakit bisa dibuat opsional |
| Apakah data yang diminta sudah minimal? | Sebagian besar. Registri murid hanya berisi nama, nomor induk, kelas, dan status. Tidak ada NIK, tanggal lahir, alamat, atau nomor telepon |
| Di mana data berlebih bisa masuk? | Isian bebas (alasan tidak masuk, catatan kebiasaan, pesan) dan lampiran foto atau PDF |
| Apakah pembacanya terbatas? | Ya, menurut peran dan penugasan, ditegakkan di database. Administrator dan kepala sekolah masih bisa membaca draf nilai; pembatasannya sudah diputuskan (D31 nomor 22) tetapi belum dikerjakan |
| Apakah masa simpannya jelas? | Untuk data induk, absensi, nilai, jurnal, audit, pesan, dan bukti supervisi: ya. Untuk 7 Kebiasaan, tugas, absensi guru, dokumen sekolah, dan akun tidak aktif: belum |
| Apa yang terjadi bila orang tua menolak? | Anak tetap belajar seperti biasa dan dicatat di buku ([templat persetujuan](TEMPLAT_PERSETUJUAN_ORANG_TUA.md)). Ini sesuai Pasal 35 ayat (1) |

**Dasar pemrosesan (usulan).** Persetujuan orang tua atau wali untuk data anak, dan tugas pelayanan publik untuk administrasi sekolah. Sekolah perlu memastikan pembagiannya, karena persetujuan dapat ditarik sedangkan sebagian catatan sekolah mungkin wajib disimpan.

## 4. Risiko terhadap hak subjek data (huruf c)

Kemungkinan dan dampak dinilai rendah, sedang, atau tinggi, dengan memperhitungkan pengamanan yang sudah ada.

| No. | Risiko | Siapa yang terdampak | Pengamanan sekarang | Kemungkinan | Dampak | Sisa risiko |
| --- | --- | --- | --- | --- | --- | --- |
| R1 | Akun administrator atau kepala sekolah diambil alih, sehingga data semua murid terbuka | Semua | 2FA tersedia, tetapi belum dipaksa bagi akun yang belum mendaftar (D24) | Sedang | Tinggi | **Tinggi** |
| R2 | Keterangan atau surat sakit anak terbaca orang yang tidak perlu | Murid | Bucket privat; dibaca wali, guru yang bertugas di kelas, administrator, dan kepala sekolah | Sedang | Tinggi | **Tinggi** |
| R3 | Data anak dimasukkan sebelum orang tua menyetujui | Murid | Aturan D27 dan templat surat. Aplikasi tidak memeriksanya | Sedang | Tinggi | **Tinggi** |
| R4 | Wali ditautkan ke anak yang salah, atau tautan tetap aktif setelah hak asuh berubah | Murid | Hanya administrator yang menautkan, setelah melihat dokumen; dapat dicabut dan tercatat | Rendah | Tinggi | Sedang |
| R5 | Data diproses di luar Indonesia tanpa dasar yang dipastikan | Semua | Kebijakan Privasi menyebut server dapat berada di luar negeri. Perjanjian penyedia belum diperiksa | Sedang | Sedang | Sedang |
| R6 | Terjadi kebocoran, tetapi sekolah terlambat memberi tahu | Semua | Kebijakan Privasi menjanjikan 3 x 24 jam. Prosedur internalnya belum ada | Sedang | Tinggi | **Tinggi** |
| R7 | Data disimpan lebih lama daripada masanya | Murid, guru, wali | Prosedur manual. Hanya laporan galat yang terhapus otomatis | Tinggi | Sedang | Sedang |
| R8 | Berkas ekspor atau CSV kata sandi awal tersebar dari perangkat staf | Murid, guru | Panduan menghapus `akun-hasil.csv` | Sedang | Tinggi | **Tinggi** |
| R9 | Perangkat bersama masih menyimpan sesi atau absensi | Murid, guru | Keluar otomatis setelah 30 menit | Sedang | Sedang | Sedang |
| R10 | Permintaan akses atau salinan tidak terpenuhi dalam 3 x 24 jam | Semua | Disusun manual; belum ada unduhan data per orang | Sedang | Sedang | Sedang |
| R11 | Data hilang atau rusak | Semua | Backup harian setelah paket Pro; uji restore belum dilakukan | Sedang | Tinggi | **Tinggi** sampai uji restore lulus |
| R12 | Kesalahan nilai atau absensi merugikan murid | Murid | Koreksi beralasan dan riwayat yang tidak dapat dihapus | Rendah | Sedang | Rendah |

## 5. Langkah pelindungan (huruf d)

### Sebelum data sekolah dimasukkan (3 Januari)

| Langkah | Menutup | Pelaksana |
| --- | --- | --- |
| Administrator dan kepala sekolah mengaktifkan 2FA, lalu saling memeriksa | R1 | Kepala sekolah |
| Kumpulkan surat persetujuan per kelas. Kelas yang belum lengkap tetap memakai absensi kertas | R3 | Wali kelas atau administrator |
| Naikkan Supabase ke Pro dan lakukan uji restore (langkah 1 dan 11 GO_LIVE) | R11 | Pemilik |
| Periksa lokasi server dan perjanjian pemrosesan data Supabase serta Cloudflare, lalu simpan salinannya | R5 | Pemilik |
| Tambahkan informasi transfer ke luar negeri di surat persetujuan **sebelum dibagikan** (bagian 6). Pasal 164 meminta informasi ini disampaikan sebelum transfer | R3, R5 | Pemilik, agen |
| Tetapkan aturan berkas ekspor: hanya di perangkat sekolah, dihapus setelah dipakai, tidak dikirim lewat grup | R8 | Kepala sekolah |
| Tunjuk narahubung kebocoran data dan sepakati prosedur di bawah | R6 | Kepala sekolah |

### Sebelum wali mulai memakai aplikasi (fase 2)

| Langkah | Menutup | Pelaksana |
| --- | --- | --- |
| Beri tahu wali bahwa surat dokter tidak wajib diunggah; cukup diperlihatkan ke guru | R2 | Sekolah |
| Tetapkan masa simpan lampiran laporan sakit. Usulan: hapus pada akhir semester | R2, R7 | Kepala sekolah |
| Tetapkan masa simpan 7 Kebiasaan, tugas, absensi guru, dokumen sekolah, dan akun tidak aktif | R7 | Kepala sekolah |

### Pekerjaan pengembang (usulan untuk backlog)

| Langkah | Menutup |
| --- | --- |
| Paksa 2FA untuk administrator dan kepala sekolah (sudah di [backlog](BACKLOG_SETELAH_LAUNCH.md) nomor 8) | R1 |
| Batasi draf nilai dari administrator dan kepala sekolah (backlog nomor 4) | R1 |
| Layani huruf sendiri, tanpa Google Fonts (backlog nomor 3) | R5 |
| Unduhan data satu murid untuk memenuhi permintaan akses | R10 |
| Daftar data yang melewati masa simpan, termasuk berkasnya, untuk disetujui kepala sekolah | R7 |
| Penanda "persetujuan orang tua sudah diterima" pada data murid | R3 |

### Usulan prosedur kegagalan pelindungan data

Pasal 117 mewajibkan prosedur internal. Rancangan singkat ini perlu disahkan sekolah.

1. **Lapor.** Siapa pun yang mencurigai kebocoran menghubungi narahubung sekolah hari itu juga: [nama dan kontak].
2. **Hentikan.** Administrator mencabut semua sesi akun terkait dan mengganti kata sandinya. Operator teknis menutup akses bila sumbernya sistem. Jangan menghapus catatan apa pun.
3. **Catat.** Tulis data apa yang terungkap, kapan, bagaimana, berapa orang terdampak, serta tindakan yang sudah dan akan dilakukan (Pasal 116).
4. **Beri tahu.** Paling lambat 3 x 24 jam sejak diketahui secara pasti, kirim pemberitahuan tertulis kepada orang yang terdampak *dan* Lembaga pelindungan data pribadi (Pasal 114). Untuk murid, pemberitahuan ditujukan kepada orang tua atau walinya. Isinya: data yang terungkap, waktu dan caranya, upaya penanganan dan pemulihan, serta narahubung.
5. **Umumkan** bila layanan sekolah terganggu atau dampaknya serius bagi masyarakat (Pasal 115).
6. **Tinjau** penyebabnya dan perbarui dokumen ini.

## 6. Usulan perbaikan teks untuk orang tua

Belum diterapkan, karena teksnya sedang menunggu dibaca pemilik (PR 2).

| Dokumen | Yang perlu ditambah |
| --- | --- |
| Kebijakan Privasi bagian 2 dan templat persetujuan | Lampiran laporan ketidakhadiran, misalnya foto surat dokter, beserta masa simpannya. Kebijakan sekarang menyebut keterangan sakit, tetapi tidak menyebut lampirannya |
| Kebijakan Privasi bagian 5 dan templat persetujuan | Tujuan transfer ke luar negeri, perjanjian pelindungannya, dan risikonya (Pasal 164) |
| Kebijakan Privasi bagian 8 | Pemberitahuan kebocoran juga dikirim ke Lembaga (Pasal 114) |
| Kebijakan Privasi bagian 1 atau 7 | Kontak petugas pelindungan data, setelah ditunjuk |

Usulan kalimat untuk bagian **Disimpan di mana** pada surat persetujuan, setelah perjanjian penyedia diperiksa:

> Data disimpan di server Supabase di [negara] supaya aplikasi dapat dibuka dari mana saja dan datanya dicadangkan setiap hari. Supabase terikat [nama perjanjian] untuk melindungi data itu. Risikonya, hukum negara tersebut berbeda dari Indonesia. Karena itu akses dibatasi menurut peran dan hak Bapak/Ibu tetap dipenuhi lewat sekolah.

Pegawai yang akunnya dibuat lewat CSV tidak melewati layar persetujuan, jadi kolom persetujuannya kosong. Sekolah perlu memberi tahu mereka secara tertulis tentang pemakaian datanya.

## 7. Kesimpulan sementara

Aplikasi dapat dipakai untuk fase guru **bila** langkah "Sebelum data sekolah dimasukkan" selesai. Pada pengaturan sekarang, enam risiko masih tinggi (R1, R2, R3, R6, R8, R11). Sebagian besar ditutup dengan tindakan sekolah, bukan perubahan aplikasi. R2 baru muncul saat wali mulai mengirim laporan pada fase 2.

Bila risikonya tetap menimbulkan kerugian atau tidak ada langkah teknis yang tersedia, sekolah dapat berkonsultasi dengan Lembaga (Pasal 122).

## 8. Saran PPDP dan pengesahan

Pasal 121 ayat (6) meminta saran PPDP didokumentasikan bila PPDP sudah ada. Isi di salinan arsip sekolah, bukan di repo publik ini.

| Hal | Isi |
| --- | --- |
| Saran PPDP | [diisi PPDP] |
| Keputusan sekolah atas saran itu | [diisi kepala sekolah] |
| Disahkan oleh, tanggal | [nama, tanggal, tanda tangan] |

**Tinjau ulang** bila risikonya berubah (Pasal 121 ayat (5)): sebelum fase 2 dibuka, saat menambah modul atau penyedia layanan, setelah kebocoran, dan paling sedikit setahun sekali.

## Sumber

- PP 33/2026 Pasal 35, 38, 87, 114-118, 120-122, dan 160-165, dibaca dari [salinan pindaian](https://docs.paralegal.id/PP/2026/PP-33-2026.pdf). Belum dicocokkan dengan salinan JDIH. Tanggal 16 Januari 2027 dihitung dari Pasal 225 (enam bulan sejak diundangkan); tanggal pengundangannya, 16 Juli 2026, berasal dari sumber sekunder.
- UU 27/2022 Pasal 4 dibaca dari [Wikisource](https://id.wikisource.org/wiki/Undang-Undang_Republik_Indonesia_Nomor_27_Tahun_2022).
- Pengamanan aplikasi dibaca dari kode dan migration. Database produksi tidak diperiksa karena project sedang dijeda.
