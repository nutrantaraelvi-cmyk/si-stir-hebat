# Alur per peran

Bagian dari [desain sistem](README.md). Setiap alur ditulis sebagai langkah yang harus bisa dituntaskan sampai hasilnya tersimpan dan terbaca kembali oleh orang yang berhak.

## 0. Pengunjung dan akun pending

```mermaid
sequenceDiagram
  actor U as Calon pengguna
  participant App
  participant Auth as Supabase Auth
  participant DB as PostgreSQL
  actor A as Admin
  U->>App: Isi /daftar (nama, email, sandi, peran diminta)
  App->>Auth: signUp
  Auth-->>U: Email verifikasi
  Auth->>DB: Buat profil role = pending
  U->>Auth: Klik tautan verifikasi
  DB-->>A: Lonceng pendaftar baru
  A->>DB: Cocokkan identitas, assign_school_role
  A->>DB: Tautkan ke registri / anak (set_account_relationship)
  U->>App: Login ulang, ruang peran terbuka
```

Selama menunggu, akun pending hanya bisa melihat dan mengubah nama sendiri serta membaca notifikasinya. Dashboard menjelaskan bahwa akun sedang menunggu aktivasi sekolah.

## 1. Administrator (Si Penjaga Sistem)

**Persiapan awal tahun ajaran** (urutan wajib, karena setiap langkah bergantung pada langkah sebelumnya):

1. `/sekolah`: isi profil sekolah, tahun ajaran, semester, mata pelajaran, KKM, kalender.
2. `/sekolah`: buat kelas untuk tahun ajaran aktif.
3. `/sekolah`: isi registri guru dan murid (data pokok, boleh tanpa akun).
4. `/sekolah`: masukkan murid ke kelas (paling banyak satu kelas aktif per murid per tahun).
5. `/sekolah`: buat penugasan guru (guru + kelas + mapel).
6. `/jadwal`: susun jadwal pelajaran dari penugasan.

**Aktivasi akun** (berulang sepanjang tahun):

1. Buka lonceng pendaftar atau `/akun-sekolah`. Antrean hanya berisi akun pending dengan email terverifikasi (maksimal 200).
2. Cocokkan identitas di luar aplikasi (tatap muka, WhatsApp sekolah, atau dokumen).
3. Tetapkan peran. Perubahan profil dan riwayat peran tercatat dalam satu transaksi.
4. Di `/tautan-akun`, cari akun lewat email persis, lalu tautkan ke registri guru/murid, atau buat pasangan wali–anak.
5. Minta pengguna masuk ulang.

**Pekerjaan rutin:** memutuskan usulan jadwal guru (wajib alasan), meninjau pengajuan perubahan data murid, mencabut sesi akun yang hilang atau dicurigai, membaca audit, menerbitkan pengumuman, mengajukan dan mencatat pelaksanaan permintaan penghapusan data.

## 2. Kepala sekolah (Si Nakhoda)

Dashboard mendahulukan hal yang menunggu keputusan.

| Alur | Langkah |
| --- | --- |
| Modul ajar | Buka pengajuan → baca → setujui atau kembalikan dengan catatan → arsipkan bila usang |
| Dokumen sekolah | Buka pengajuan → unduh versi aktif dan versi lama → setujui atau minta revisi → arsipkan |
| Koreksi absensi guru | Buka pengajuan koreksi → setujui atau tolak; koreksi baru berlaku setelah disetujui |
| Supervisi akademik | Buat sesi untuk guru → Pra-Observasi → Observasi → Pasca-Observasi → Tindak Lanjut (unggah bukti tahap 4, `follow_up_status` sampai `complete` dengan evaluasi) → terbitkan → ekspor. Rinci di [ALUR_KEPALA_SEKOLAH](ALUR_KEPALA_SEKOLAH.md#4-supervisi-akademik) |
| Pemantauan | Ringkasan sekolah (`dashboard_overview`), rekap absensi, rekap asesmen termasuk draf, audit log |
| Permintaan penghapusan | Baca alasan admin → setujui atau tolak dengan catatan |
| Pengumuman | Tulis, terbitkan, arsipkan |

## 3. Guru (Si Penggerak)

**Satu hari mengajar:**

```mermaid
flowchart TD
  M[Masuk] --> CI[Check-in kehadiran guru]
  CI --> L{Ada laporan<br/>ketidakhadiran wali?}
  L -- ya --> R[Tinjau: setujui / tolak]
  L -- tidak --> AB
  R --> AB[Buka sesi absensi kelas<br/>roster disalin saat sesi dibuat]
  AB --> IS[Isi status per murid<br/>atau impor Excel dengan pratinjau]
  IS --> J[Tulis jurnal mengajar]
  J --> MT[Terbitkan materi / tugas]
  MT --> UB[Beri umpan balik pengumpulan]
  UB --> KB[Validasi 7 Kebiasaan kelas]
  KB --> CO[Check-out]
```

| Alur | Langkah |
| --- | --- |
| Absensi murid | Pilih kelas tugas → buat sesi tanggal itu → isi status; sel kosong tetap "belum diisi" → koreksi wajib alasan |
| Absensi offline | Buka halaman absensi saat masih online → koneksi putus → isi → perubahan diantrekan di perangkat → terkirim otomatis saat online |
| Kehadiran guru | Check-in/out untuk diri sendiri → bila salah, ajukan koreksi ke kepala sekolah |
| Modul ajar dan dokumen | Susun draf → unggah berkas → ajukan → perbaiki bila dikembalikan → ajukan ulang |
| Materi dan tugas | Draf → terbitkan ke kelas tugas → terima pengumpulan → tulis umpan balik draf → terbitkan |
| Asesmen | Buat asesmen dari penugasan → isi nilai mentah dan maksimum → terbitkan → koreksi beralasan bila perlu → ekspor CSV/XLSX/PDF |
| Jadwal | Lihat jadwal penugasan → usulkan perubahan → tunggu keputusan admin |
| Komunikasi | Kirim dan balas pesan dengan wali murid pada kelas penugasan |
| Supervisi | Baca hasil dan bukti setelah kepala sekolah menerbitkan |

## 4. Murid (Si Penjelajah)

Kalimat pendek, tombol besar, tanpa istilah administrasi. Murid kelas rendah sering dibantu wali.

1. Masuk → lihat "Tugasku" di dashboard.
2. `/tugas`: buka tugas kelas → kirim jawaban (sekali, sebelum tenggat).
3. Lihat umpan balik setelah guru menerbitkan.
4. `/asesmen`: lihat nilai yang sudah terbit.
5. `/absensi`: lihat kehadiran sendiri.
6. `/kebiasaan`: lihat catatan 7 Kebiasaan yang diisi wali.
7. `/perubahan-data`: ajukan perbaikan data diri (misalnya salah ketik nama), bisa dibatalkan sebelum diputuskan.

## 5. Orang tua/wali (Si Pendamping)

Desain lengkap peran ini ada di [ALUR_ORANG_TUA.md](ALUR_ORANG_TUA.md).

```mermaid
flowchart TD
  M[Masuk] --> P{Punya lebih<br/>dari satu ananda?}
  P -- ya --> PA[Pilih ananda]
  P -- tidak --> D
  PA --> D[Ruang orang tua]
  D --> K[Isi 7 Kebiasaan<br/>pilih tanggal]
  D --> LK[Kirim laporan<br/>ketidakhadiran]
  D --> H[Lihat kehadiran<br/>30 catatan terakhir]
  D --> T[Lihat tugas, umpan balik,<br/>nilai yang terbit]
  D --> C[Pesan ke guru kelas]
  LK --> W[Tunggu keputusan guru<br/>notifikasi di aplikasi]
```

| Alur | Langkah |
| --- | --- |
| 7 Kebiasaan | Pilih ananda dan tanggal → centang tujuh kebiasaan → simpan → guru memvalidasi; mengubah isi setelah divalidasi mengembalikan status ke menunggu |
| Laporan ketidakhadiran | Pilih ananda, tanggal, alasan, lampiran opsional → kirim → guru setujui atau tolak → bila disetujui dan sesi absensi ada, status absensi terisi |
| Pemantauan | Kehadiran (via portal, 30 catatan terakhir per anak), tugas dan nilai yang terbit, jadwal kelas ananda |
| Komunikasi | Kirim pesan ke guru yang mengajar di kelas ananda |
