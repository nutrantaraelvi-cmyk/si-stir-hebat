# Skenario lintas peran dan kegagalan sistem

Bagian dari [desain sistem](README.md). Skenario di sini melibatkan lebih dari satu peran, atau berasal dari kondisi teknis yang bisa menimpa siapa saja. Label status sama dengan [kasus tepi per peran](KASUS_TEPI_PERAN.md).

## A. Siklus sekolah

### S-01 Pergantian tahun ajaran dan kenaikan kelas

**Ada:** kelas dimiliki tahun ajaran, murid paling banyak punya satu kelas aktif per tahun, UUID registri tetap sama lintas tahun, dan snapshot nama menjaga histori.

**Celah:** belum ada alur "naik kelas" massal. Admin harus memasukkan setiap murid ke kelas tahun baru satu per satu, lalu membuat ulang penugasan guru dan jadwal.

**Usulan alur:**

1. Admin membuat tahun ajaran baru dan kelasnya.
2. Wizard kenaikan: pilih kelas asal, tandai murid naik, tinggal, atau lulus, pilih kelas tujuan.
3. Satu RPC transaksional membuat keanggotaan baru dan menutup yang lama.
4. Salin penugasan guru dari tahun lalu sebagai draf untuk diperiksa.
5. Murid kelas 6 yang lulus: nonaktifkan registri, lepas tautan akun murid dan wali sesuai [prosedur retensi](../PROSEDUR_RETENSI_OPERATOR.md).

**Dampak per peran saat pergantian:** guru kehilangan akses kelas lama begitu penugasan tahun lalu berakhir. Wali tetap melihat ananda, tetapi materi dan nilai yang tampil mengikuti kelas aktif. Kepala sekolah tetap bisa membaca rekap tahun lalu.

### S-02 Murid pindah di tengah tahun

| Arah | Langkah | Status |
| --- | --- | --- |
| Pindah kelas di sekolah yang sama | Tutup keanggotaan lama, buat yang baru. Sesi absensi lama tetap memakai snapshot | **Ada** (manual) |
| Keluar sekolah | Nonaktifkan registri, lepas tautan murid dan wali, simpan histori selama retensi | **Ada** sebagai prosedur |
| Masuk dari sekolah lain | Registri baru, keanggotaan, lalu aktivasi akun murid dan wali | **Ada** |

### S-03 Satu orang dua peran

Kasus nyata di SD: guru yang juga punya anak di sekolah, atau kepala sekolah yang juga mengajar.

**Keadaan sekarang:** satu akun satu peran, peran ditetapkan sekali.

**Keputusan yang diminta:**

- **Opsi 1, dua akun dengan dua email.** Tidak perlu perubahan kode, tetapi merepotkan dan email kedua harus ada.
- **Opsi 2, peran utama plus relasi.** Guru tetap `teacher`, tetapi boleh punya relasi wali–anak. Fungsi `can_*` untuk wali perlu memeriksa relasi, bukan hanya `role = 'parent'`. Perlu migrasi dan tes RLS.
- **Opsi 3, beberapa peran per akun dengan pemilih ruang.** Paling fleksibel, perubahan terbesar pada RLS.

Rekomendasi: opsi 2 untuk guru yang juga wali, karena RLS wali sudah berbasis relasi anak. Untuk kepala sekolah yang mengajar, cukup penugasan guru bila RLS guru diperluas ke `principal` yang punya penugasan.

### S-04 Guru berhenti atau mutasi

1. Admin menonaktifkan penugasan dan registri guru.
2. Materi, nilai, jurnal, dan modul tetap tersimpan atas nama snapshot guru.
3. Draf milik guru itu tidak bisa dibaca orang lain (D2) dan menjadi yatim. **Keputusan:** dibiarkan sampai retensi, atau ada alur serah terima draf.
4. Percakapan dengan wali berhenti; wali tidak bisa membalas lagi karena pasangan tidak lagi aktif.
5. Sesi akun dicabut oleh admin.

### S-05 Hari libur dan kalender

Kalender sekolah punya jenis `libur` dan `hari_besar`. **Perlu dicek:** apakah pembuatan sesi absensi dan pengisian kebiasaan mencegah atau memperingatkan pada hari libur. Bila tidak, rekap bisa menghitung "belum diisi" pada hari yang memang libur. **Usulan:** rekap mengecualikan tanggal libur dari penyebut.

## B. Alur yang berpindah tangan

### S-10 Laporan ketidakhadiran: dari wali sampai rekap

```mermaid
sequenceDiagram
  actor W as Wali
  actor G as Guru kelas
  participant DB
  actor K as Kepala sekolah
  W->>DB: Kirim laporan (submitted)
  DB-->>G: Notifikasi laporan baru
  alt Sesi absensi tanggal itu belum ada
    G->>DB: Setujui
    DB-->>G: Ditolak (55000), buka sesi dulu
    G->>DB: Buat sesi, lalu setujui
  end
  G->>DB: Setujui (confirmed)
  DB->>DB: Isi status absensi + audit dalam satu transaksi
  DB-->>W: Notifikasi keputusan
  K->>DB: Baca rekap
```

| Kemungkinan | Hasil |
| --- | --- |
| Wali melaporkan ananda sakit atau izin | **Ada:** wali memilih Sakit/Izin, guru boleh mengganti saat konfirmasi, absensi tercatat sesuai jenis (`20261222090000_guardian_absence_kind.sql`). Laporan wali tidak pernah tercatat Alpa |
| Guru sudah mengisi status sebelum laporan disetujui | Persetujuan menimpa status dengan `absent` lewat `save_attendance` dan tercatat di audit beserta alasan otomatis |
| Wali yang sama mengirim dua laporan untuk murid dan tanggal sama | Ditolak oleh indeks unik selama laporan pertama masih `submitted` | 
| Ayah dan ibu masing-masing mengirim laporan untuk tanggal sama | Keduanya masuk karena keunikan per akun wali; guru menyetujui satu dan menolak yang lain |
| Guru tidak pernah menindaklanjuti | Laporan tetap `submitted`. **Usulan:** pengingat ke guru setelah 2 hari sekolah dan tampil di dashboard kepala sekolah |
| Relasi wali dicabut setelah laporan dikirim | Laporan tetap ada untuk guru; wali kehilangan akses membaca keputusan |

### S-11 7 Kebiasaan: wali, guru, murid

- Wali mengisi, guru memvalidasi, murid membaca. Rekap guru tanpa peringkat (D6).
- Wali mengubah isi setelah divalidasi: status kembali menunggu, guru melihatnya lagi di antrean.
- Guru pindah kelas: validasi lama tetap tercatat dengan nama validator.
- **Keputusan:** apakah validasi guru wajib setiap hari atau cukup mingguan. Beban guru kelas dengan 30 murid adalah 150 validasi per minggu.

### S-12 Supervisi: kepala sekolah dan guru

Guru tidak melihat apa pun sampai hasil terbit. Bukti tahap 4 di Storage mengikuti baris induk, jadi guru lain, admin, murid, dan wali tidak bisa mengunduhnya meski tahu path berkas.

### S-13 Notifikasi yang tujuannya sudah tidak bisa dibuka

Contoh: wali mendapat notifikasi tugas, lalu relasinya dicabut. Notifikasi masih ada di daftar miliknya, tetapi halaman tujuan memeriksa izin lagi dan menampilkan kosong atau pesan akses. **Ada.** Isi notifikasi hanya petunjuk umum, sehingga tidak membocorkan data.

## C. Kegagalan teknis

| Kode | Kondisi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| S-20 | Sinyal lemah, respons simpan hilang | Mutasi memakai `request_id`; kirim ulang tidak menggandakan | **Ada** |
| S-21 | Offline total di kelas | Hanya absensi murid yang punya antrean offline. Modul lain menampilkan galat | **Ada** untuk absensi. **Usulan:** pesan jelas "belum tersimpan" di modul lain |
| S-22 | Sesi habis (30 menit) saat mengisi formulir panjang | Pengguna dikeluarkan | **Perlu dicek**: apakah isian formulir hilang. **Usulan:** peringatan 2 menit sebelum keluar dan simpan draf lokal untuk teks panjang (jurnal, modul) |
| S-23 | Dua tab atau dua perangkat mengubah data sama | Revisi basi menghasilkan `40001` dan layar meminta muat ulang | **Ada** |
| S-24 | Supabase sedang gangguan | Halaman menampilkan galat muat; angka nol dibedakan dari gagal memuat | **Ada** di dashboard; **perlu dicek** di semua modul |
| S-25 | Deploy versi baru saat pengguna aktif | Service worker memperbarui aset | **Perlu dicek**: antrean offline harus tetap terbaca oleh versi baru |
| S-26 | Hosting pindah dari Vercel ke Cloudflare | Redirect URL Auth harus ikut pindah, kalau tidak tautan verifikasi email dan pemulihan sandi gagal | **Keputusan** D15, sedang berjalan |
| S-27 | CAPTCHA diaktifkan dengan urutan salah | Semua login gagal | Ikuti urutan di [CHECKLIST_PEMILIK](../CHECKLIST_PEMILIK.md): site key dan deploy dulu, baru CAPTCHA di Supabase |
| S-28 | Database rusak atau terhapus | Pulihkan dari backup | **Celah** operasional: uji restore belum pernah dijalankan (gate 2 di PROJECT_STATUS) |

## D. Keamanan dan penyalahgunaan

| Kode | Ancaman | Pengaman | Status |
| --- | --- | --- | --- |
| S-30 | Murid menebak URL atau ID data teman | RLS per baris | **Ada** |
| S-31 | Pengguna mengubah request di DevTools untuk menetapkan peran sendiri | Peran hanya lewat RPC admin; metadata pendaftar diabaikan | **Ada** |
| S-32 | Akun guru dibobol | 2FA opsional, logout otomatis, admin mencabut sesi, audit | **Ada**. **Keputusan:** wajibkan 2FA untuk admin dan kepala sekolah |
| S-33 | HP wali hilang dalam keadaan masuk | Wali atau admin mencabut semua sesi | **Ada** |
| S-34 | Berkas Storage dibagikan lewat tautan | Bucket privat; aplikasi mengunduh lewat `download()` dengan sesi pengguna, tanpa tautan publik, sehingga path berkas saja tidak cukup untuk membuka. Berkas yang sudah tersimpan di perangkat tetap bisa diteruskan | **Ada** |
| S-35 | Admin menyalahgunakan akses data anak | Admin tidak membaca draf akademik, percakapan, atau notifikasi orang lain; aksi admin tercatat | **Ada** sebagian. **Usulan:** kepala sekolah meninjau audit admin tiap bulan |

## E. Daftar keputusan yang terkumpul

Ringkasan semua sel **Keputusan** dan **Celah** prioritas tinggi dari empat berkas desain sistem. Urutan menurut dampak bagi operasi sekolah. Baris bertanda **Diputuskan** sudah dijawab di [DECISIONS.md](../DECISIONS.md) tanggal 24 Desember 2026, tetapi belum tentu sudah dikerjakan.

| Prioritas | Kode | Pertanyaan | Mengapa penting |
| --- | --- | --- | --- |
| Selesai | S-10 | Laporan wali yang disetujui harus tercatat Sakit/Izin, bukan Alpa | Sudah di produksi |
| Tinggi | A-01, K-06 | Bagaimana mengganti peran yang salah atau saat kepala sekolah berganti? | **Diputuskan** D29: menyusul sesudah launch. Saat ini tidak ada jalur di aplikasi |
| Tinggi | P-05 | Wali tanpa email login dengan apa? | **Diputuskan** D25: email keluarga |
| Tinggi | S-01 | Alur kenaikan kelas massal | Pekerjaan admin terbesar setiap Juli |
| Tinggi | A-06, A-07 | Prosedur darurat admin dan reset 2FA | Tanpa ini, satu HP hilang bisa mengunci sekolah |
| Tinggi | S-28 | Jadwal uji restore backup | **Diputuskan** D33: setelah UAT dan sebelum data asli, lalu tiap semester. Uji pertama belum dilakukan |
| Sedang | G-02 | Guru pengganti | **Diputuskan** D31 no. 24: penugasan sementara dari administrator |
| Sedang | S-03 | Guru yang juga wali | **Diputuskan** D31 no. 26: satu akun dengan relasi anak; sampai dikerjakan, dua akun |
| Sedang | M-01, M-02 | Kirim ulang dan terlambat mengumpulkan tugas | **Diputuskan** D31 no. 28: boleh, dengan tanda terlambat dan versi lama disimpan |
| Sedang | P-03 | Menolak pendaftar spam | Antrean admin tetap bersih |
| Sedang | S-22 | Isian hilang saat sesi habis | Guru menulis jurnal dan modul panjang |
| Rendah | K-05, W-11 | PD-04, PD-10 | **Diputuskan** D31 no. 23: akses tetap seperti [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| Rendah | W-10 | Batas portal 30 catatan | **Diputuskan** D31 no. 30: ada rekap bulanan |
| Siap di branch | K-03 | Draf asesmen tertutup bagi administrator dan kepala sekolah | **Diputuskan** D31 no. 22; `20261231100000`, belum di produksi |
