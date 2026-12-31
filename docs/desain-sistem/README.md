# Desain sistem SI STIR HEBAT

Disusun 22 Desember 2026 dari kode, migrasi, dan dokumen yang ada di repo. Dokumen ini merangkum cara sistem bekerja untuk semua peran, alur utamanya, dan kemungkinan yang dihadapi setiap peran, termasuk celah yang belum tertutup.

Dokumen ini tidak menggantikan sumber resmi. Jika berbeda, yang berlaku adalah [keputusan pemilik](../DECISIONS.md), lalu [PRD operasional](../PRD_OPERASIONAL.md), [matriks RBAC](../RBAC_MATRIX.md), dan [arsitektur database](../ARSITEKTUR_DATABASE.md). Angka dan status terkini ada di [PROJECT_STATUS](../PROJECT_STATUS.md).

| Berkas | Isi |
| --- | --- |
| README.md (ini) | Prinsip, arsitektur, siklus hidup akun, mesin status setiap alur kerja, peta rute per peran |
| [ALUR_PER_PERAN.md](ALUR_PER_PERAN.md) | Perjalanan harian dan alur utama setiap peran, langkah demi langkah |
| [ALUR_ADMINISTRATOR.md](ALUR_ADMINISTRATOR.md) | Alur lengkap dan desain sistem administrator: persiapan tahun ajaran, aktivasi dua langkah, penautan, keamanan, RPC, pola implementasi, celah, UAT |
| [ALUR_GURU.md](ALUR_GURU.md) | Alur dan desain sistem khusus guru: prasyarat, peta layanan, alur rinci, aturan akses, desain layar, celah |
| [ALUR_MURID.md](ALUR_MURID.md) | Alur dan desain sistem khusus murid: syarat akses, peta layar, alur tugas sampai umpan balik, data, akses, galat, celah |
| [ALUR_ORANG_TUA.md](ALUR_ORANG_TUA.md) | Desain lengkap peran orang tua/wali: model data, siklus akun, peta layar, alur per layanan, matriks izin, celah dan urutan penerapan |
| [ALUR_KEPALA_SEKOLAH.md](ALUR_KEPALA_SEKOLAH.md) | Alur dan desain sistem kepala sekolah secara rinci: mesin status keputusan, supervisi, desain meja keputusan, celah, rencana bertahap |
| [KASUS_TEPI_PERAN.md](KASUS_TEPI_PERAN.md) | Kemungkinan dan kasus tepi per peran: apa yang terjadi, apa yang dilakukan sistem |
| [SKENARIO_LINTAS_PERAN.md](SKENARIO_LINTAS_PERAN.md) | Kejadian yang melibatkan beberapa peran sekaligus, kegagalan teknis, dan siklus tahun ajaran |

### Cara membaca status

Setiap kasus diberi salah satu label berikut.

- **Ada**: perilaku sudah diterapkan di kode atau migrasi lokal dan diuji dengan API tiruan atau PGlite. Belum berarti lulus UAT dengan akun sekolah nyata.
- **Celah**: kebutuhan nyata yang belum punya jalur di sistem. Perlu desain dan implementasi.
- **Keputusan**: sistem bisa dibuat dengan beberapa cara, dan pilihannya milik sekolah atau pemilik.
- **Usulan**: saran dari dokumen ini, belum diputuskan.

## 1. Prinsip desain

1. **Database adalah penjaga terakhir.** Menu yang disembunyikan hanya kenyamanan. Hak akses ditegakkan oleh RLS, grant kolom, trigger, dan RPC di PostgreSQL.
2. **Cakupan sempit secara bawaan.** Guru hanya melihat kelas yang diampu, wali hanya anak yang sudah diverifikasi, murid hanya dirinya dan hasil yang sudah terbit.
3. **Admin bukan penyetuju akademik.** Admin mengurus akun, data master, dan jadwal. Keputusan akademik (modul ajar, supervisi, dokumen, koreksi absensi guru) ada di kepala sekolah.
4. **Tidak ada hapus, yang ada nonaktif.** Histori dijaga dengan kolom `is_active`, snapshot nama, dan tabel event append-only.
5. **Setiap mutasi aman diulang.** `request_id` mencegah baris ganda saat jaringan putus. `revision` mendeteksi dua orang mengubah data yang sama (galat `40001`).
6. **Kosong berbeda dari nol.** Status absensi `NULL` artinya belum diisi. Kebiasaan tanpa baris artinya belum diisi, `false` artinya tidak dilakukan. Nilai 0 berbeda dari nilai kosong.
7. **Bahasa sesuai pembaca.** Murid disapa *kamu*, guru dan admin *Anda*, wali dan kepala sekolah *Bapak/Ibu* ([panduan persona](../PANDUAN_PERSONA_RUANG.md)).

## 2. Arsitektur ringkas

```mermaid
flowchart LR
  subgraph Klien
    P[Ponsel / laptop<br/>React 19 + Vite SPA]
    SW[Service worker<br/>antrean absensi offline]
  end
  subgraph Supabase
    AU[Auth<br/>email + kata sandi, TOTP]
    PG[(PostgreSQL<br/>RLS, RPC, trigger)]
    ST[Storage privat<br/>3 bucket]
  end
  P --> AU
  P --> PG
  P --> ST
  P <--> SW
  CI[GitHub Actions<br/>verify] --> CF[Cloudflare Workers<br/>hosting statis]
  CF --> P
```

Tidak ada server aplikasi sendiri. Browser mengirim kunci publik dan JWT pengguna. Semua logika otorisasi dan transaksi lintas tabel ada di PostgreSQL. Bucket Storage (`supervision-evidence`, `school-documents`, `class-material-files`) mengikuti izin baris induknya.

## 3. Peran dan cakupan data

| Peran | Kode `profiles.role` | Cakupan data | Tanggung jawab utama |
| --- | --- | --- | --- |
| Anonim | (tanpa sesi) | Halaman publik, login, daftar, lupa kata sandi | Masuk atau mendaftar |
| Pending | `pending` | Profil sendiri, notifikasi sendiri | Verifikasi email, menunggu aktivasi |
| Administrator | `administrator` | Seluruh data master dan akun; bukan draf akademik orang lain | Akun, peran, penautan, kelas, penugasan, jadwal |
| Kepala sekolah | `principal` | Ringkasan sekolah, semua pengajuan guru, supervisi | Keputusan akademik dan tindak lanjut |
| Guru | `teacher` | Kelas dan mapel pada penugasan aktif | Absensi, pembelajaran, penilaian, validasi |
| Murid | `student` | Data diri dan hasil terbit kelasnya | Belajar, mengumpulkan tugas |
| Orang tua/wali | `parent` | Anak yang relasinya sudah diverifikasi admin | Kebiasaan, laporan ketidakhadiran, komunikasi |

Satu akun hanya punya satu peran. Peran ditetapkan sekali dari `pending` (lihat bagian 4 dan [skenario S-03](SKENARIO_LINTAS_PERAN.md#s-03-satu-orang-dua-peran)).

## 4. Siklus hidup akun

```mermaid
stateDiagram-v2
  [*] --> Anonim
  Anonim --> PendingBelumVerifikasi: daftar di /daftar
  PendingBelumVerifikasi --> PendingTerverifikasi: klik tautan email
  PendingTerverifikasi --> Berperan: admin cocokkan identitas<br/>dan tetapkan peran
  Berperan --> Tertaut: admin tautkan ke registri<br/>guru/murid atau anak
  Tertaut --> Berperan: tautan dicabut
  Berperan --> Berperan: sesi dicabut admin /<br/>keluar semua perangkat
  Tertaut --> Nonaktif: murid keluar / guru berhenti<br/>(registri dinonaktifkan)
```

- Pendaftar memilih peran yang diminta (`requested_role`), tetapi pilihan itu hanya petunjuk. `assign_school_role` menolak email yang belum terverifikasi dan hanya menerima peran kepala sekolah, guru, murid, atau wali. Peran administrator tidak bisa diberikan lewat aplikasi.
- **Berperan belum berarti bisa bekerja.** Guru tanpa tautan registri dan penugasan tidak melihat kelas apa pun. Wali tanpa relasi anak terverifikasi melihat ruang kosong. Ini sengaja.
- Admin juga boleh membuat akun langsung (D9).

## 5. Mesin status setiap alur kerja

Nilai status diambil dari CHECK constraint migrasi.

### Kehadiran

```mermaid
stateDiagram-v2
  direction LR
  state "Absensi murid (per peserta)" as A {
    [*] --> BelumDiisi
    BelumDiisi --> Hadir
    BelumDiisi --> Sakit
    BelumDiisi --> Izin
    BelumDiisi --> Alpa
    Hadir --> Sakit: koreksi beralasan
  }
  state "Laporan ketidakhadiran wali" as L {
    [*] --> submitted
    submitted --> confirmed: guru kelas setuju<br/>(isi absensi bila tepat 1 sesi cocok)
    submitted --> rejected: guru menolak
  }
```

| Alur | Status | Siapa memindahkan | Migrasi |
| --- | --- | --- | --- |
| Absensi murid | `NULL` → `present` / `sick` / `excused` / `absent` | Guru kelas; koreksi tercatat di `attendance_changes` | `attendance_*` |
| Laporan wali | `submitted` → `confirmed` / `rejected` | Wali mengirim, guru kelas memutuskan | `20261118000200`, `20261120050000` |
| Koreksi absensi guru | `pending` → `approved` / `rejected` | Guru mengajukan, kepala sekolah memutuskan | `20261120042600` |

### Pembelajaran dan administrasi akademik

| Alur | Status | Pelaku | Catatan |
| --- | --- | --- | --- |
| Modul ajar | `draft` → `submitted` → `approved` / `returned` → `archived` | Guru menyusun dan mengajukan, kepala sekolah memutuskan | `returned` kembali bisa diedit guru |
| Dokumen sekolah | `draft` → `submitted` → `approved` / `needs_revision` → `archived` | Guru, kepala sekolah; admin kelola teknis | Setiap unggahan membuat versi baru |
| Materi dan tugas | `draft` → `published` → `archived` | Guru pemilik | Murid/wali hanya membaca `published` |
| Pengumpulan tugas | (sekali kirim) | Murid | Sekali, sebelum tenggat, tidak bisa diubah |
| Umpan balik tugas | `draft` → `published` | Guru | Draf hanya terbaca penulis (D2) |
| Asesmen | `draft` → `published` | Guru penugasan | Koreksi setelah terbit wajib beralasan |
| Pengumuman | `draft` → `published` → `archived` | Admin, kepala sekolah | |
| Usulan jadwal | `pending` → `accepted` / `rejected` | Guru mengusulkan, admin memutuskan dengan alasan | Tidak bisa diterima bila penugasan pengusul sudah dicabut atau jadwal nonaktif |
| 7 Kebiasaan | (tanpa baris) → `pending` → `validated`; isi berubah → `pending` | Wali mengisi, guru memvalidasi | Validasi lama gugur saat isi berubah |

### Supervisi akademik

```mermaid
stateDiagram-v2
  direction LR
  [*] --> PraObservasi
  PraObservasi --> Observasi
  Observasi --> PascaObservasi
  PascaObservasi --> TindakLanjut
  TindakLanjut --> Terbit: kepala sekolah terbitkan
  Terbit --> [*]
  note right of TindakLanjut: follow_up_status<br/>planned, in_progress, complete
```

Tahap hanya maju satu langkah dan tidak bisa mundur. Setelah terbit, baris terkunci dan guru yang disupervisi baru bisa membaca hasil serta bukti tahap 4.

### Data pribadi

| Alur | Status | Pelaku |
| --- | --- | --- |
| Pengajuan perubahan data murid | `submitted` → `approved` / `rejected`, atau `cancelled` oleh murid | Murid mengajukan, admin memutuskan; nama yang disetujui langsung diterapkan ke registri |
| Permintaan penghapusan data | `pending` → `approved` / `rejected` → `executed` | Admin mengajukan, kepala sekolah memutuskan, admin mencatat pelaksanaan |

## 6. Peta rute per peran

Tanda **v** berarti rute dipakai peran itu. Rute tetap bisa dibuka langsung oleh siapa pun yang masuk, tetapi data yang dikembalikan mengikuti RLS dan halaman menjelaskan bila akses tidak sesuai.

| Rute | Admin | Kepsek | Guru | Murid | Wali |
| --- | --- | --- | --- | --- | --- |
| `/dashboard`, `/akun`, `/notifikasi`, `/pengumuman` | v | v | v | v | v |
| `/akun-sekolah`, `/tautan-akun`, `/sekolah` | v | baca `/sekolah` | | | |
| `/perubahan-data` | v (tinjau) | | | v (ajukan) | |
| `/audit` | v | v | | | |
| `/jadwal` | v | v | v | v | v |
| `/absensi` | v (baca) | v (baca) | v | v (diri) | |
| `/absensi-guru` | v (baca) | v (putuskan koreksi) | v | | |
| `/jurnal` | v (baca) | v (baca) | v | | |
| `/modul-ajar`, `/dokumen` | v (baca) | v (putuskan) | v | | |
| `/supervisi` | | v | v (hasil sendiri) | | |
| `/materi`, `/tugas` | v (baca) | v (baca) | v | v | v |
| `/asesmen` | v (baca) | v (baca) | v | v (terbit) | v (terbit) |
| `/kebiasaan` | v (baca) | v (baca) | v (validasi) | v (baca) | v (isi) |
| `/komunikasi` | | | v | | v |
| `/ruang-orang-tua`, `/laporan-ketidakhadiran` | | | v (tinjau laporan) | | v |

## 7. Pengaman lintas peran

| Pengaman | Perilaku | Status |
| --- | --- | --- |
| Logout otomatis | Sesi berakhir setelah 30 menit tanpa aktivitas | **Ada** |
| Keluar dari semua perangkat | Pengguna mencabut semua sesinya | **Ada** |
| Pencabutan sesi oleh admin | Admin mengakhiri sesi akun tertentu, tercatat di audit | **Ada** |
| 2FA TOTP | Opsional per akun, memakai aplikasi autentikator | **Ada** (perlu MFA TOTP aktif di Auth produksi) |
| CAPTCHA Turnstile | Kode siap, mati selama site key kosong | **Ada, belum aktif** |
| Audit log | View `audit_log` untuk admin dan kepala sekolah | **Ada** |
| Notifikasi | Hanya petunjuk umum dan tautan; halaman tujuan memeriksa izin lagi | **Ada** |
