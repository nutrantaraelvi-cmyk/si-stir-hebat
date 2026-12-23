# Alur dan desain sistem: Murid

Disusun 22 Desember 2026 dari kode (`src/app/dashboard/StudentWorkspace.tsx`, `src/features/learning`, `src/features/attendance`, `src/features/data-changes`, `src/utils/permissions.ts`) dan migrasi di `supabase/migrations`. Dokumen ini memperdalam bagian Murid di [ALUR_PER_PERAN](ALUR_PER_PERAN.md#4-murid-si-penjelajah) dan [KASUS_TEPI_PERAN](KASUS_TEPI_PERAN.md#murid). Label status (**Ada**, **Celah**, **Keputusan**, **Usulan**) mengikuti [README](README.md#cara-membaca-status).

## 1. Ringkasan

Murid (persona *Si Penjelajah*) memakai aplikasi untuk empat hal: **belajar** (materi, tugas, jadwal, hasil asesmen), **memantau keseharian** (kehadiran, 7 Kebiasaan), **menerima kabar** (notifikasi, pengumuman), dan **mengurus data diri** (profil, pengajuan perubahan data, kata sandi).

Murid hampir selalu membaca. Hanya ada tiga tindakan tulis:

| Tindakan | Jalur tulis | Sekali atau berulang |
| --- | --- | --- |
| Mengirim jawaban tugas | `insert` ke `task_submissions` (hanya kolom `task_id`, `answer`), dijaga trigger `guard_task_submission` | Sekali per tugas |
| Mengajukan perubahan data | RPC `submit_student_data_change` | Satu pengajuan terbuka per jenis data |
| Membatalkan pengajuan | RPC `cancel_student_data_change` dengan `expected_revision` | Hanya selagi `submitted` |

Mengganti kata sandi, 2FA, dan keluar dari semua perangkat memakai jalur akun umum yang sama untuk semua peran.

## 2. Syarat agar murid bisa bekerja

Akun berperan `student` belum otomatis melihat apa-apa. Ada empat syarat berurutan, dan setiap syarat yang belum terpenuhi menghasilkan tampilan berbeda.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Pending: daftar di /daftar<br/>atau dibuat admin (D9)
  Pending --> BerperanMurid: admin tetapkan peran student<br/>(email sudah terverifikasi)
  BerperanMurid --> Tertaut: admin tautkan ke registri<br/>students.profile_id
  Tertaut --> Berkelas: admin masukkan ke kelas aktif<br/>class_enrollments.is_active
  Berkelas --> Tertaut: keanggotaan ditutup<br/>(pindah / ganti tahun)
  Tertaut --> Nonaktif: registri dinonaktifkan<br/>(lulus / keluar)
  Berkelas --> Nonaktif
```

| Keadaan | Yang dilihat murid | Sebab di database |
| --- | --- | --- |
| Pending | Ruang tunggu aktivasi, notifikasi sendiri | `profiles.role = 'pending'` |
| Berperan, belum tertaut | Dashboard murid tampil, tetapi materi, tugas, nilai, kehadiran kosong; pengajuan perubahan data ditolak | Semua kebijakan murid mensyaratkan `students.profile_id = auth.uid()` dan `students.is_active` |
| Tertaut, belum berkelas | Profil terbaca; materi, tugas, jadwal kosong; tidak bisa mengirim jawaban | Baca materi dan trigger pengumpulan mensyaratkan `class_enrollments.is_active` pada kelas aktif |
| Berkelas | Semua fitur murid berfungsi | |
| Nonaktif | Data lama tidak lagi terbaca, notifikasi baru berhenti | `students.is_active = false` gugur di setiap kebijakan dan di `student_audience` |

**Celah:** halaman belum membedakan "belum ada tugas" dari "akunmu belum ditautkan ke kelas". Keduanya tampil kosong. **Usulan:** satu pemeriksaan kesiapan di dashboard murid (punya registri aktif? punya kelas aktif?) yang menampilkan pesan *"Akunmu belum terhubung ke kelas. Minta bantuan wali kelas atau operator sekolah."*

## 3. Peta layar murid

```mermaid
flowchart TD
  L[/login/] --> D[/dashboard<br/>Ruang Si Penjelajah/]
  D --> B[Belajar]
  D --> K[Keseharianku]
  D --> I[Info untukmu]
  D --> A[Akun]
  B --> MA[/materi/]
  B --> TG[/tugas/]
  B --> JD[/jadwal/]
  B --> AS[/asesmen/]
  K --> AB[/absensi<br/>kehadiran sendiri/]
  K --> KB[/kebiasaan<br/>baca saja/]
  I --> NT[/notifikasi/]
  I --> PG[/pengumuman/]
  A --> AK[/akun<br/>profilku/]
  A --> KS[/kata-sandi/]
  A --> PD[/perubahan-data/]
  NT -. tautan .-> TG
  NT -. tautan .-> MA
  NT -. tautan .-> AS
  NT -. tautan .-> PD
```

Dashboard (`StudentWorkspace`) disusun dalam empat kelompok bernomor: 01 Belajar, 02 Keseharianku, 03 Info untukmu, 04 Akun. Di atasnya ada sambutan "Yuk, mulai belajar!" dengan tombol utama **Buka materi** dan tombol kedua **Lihat tugasku**, lalu pintasan pribadi (bawaan: materi, tugas, jadwal, asesmen) yang disimpan per perangkat.

Rute yang tidak untuk murid (`/komunikasi`, `/dokumen`, `/jurnal`, `/modul-ajar`, `/supervisi`, `/akun-sekolah`, dan lainnya) tidak muncul di menu. Bila dibuka lewat URL, RLS mengembalikan kosong atau galat `42501` dan halaman menjelaskan bahwa akses tidak sesuai.

## 4. Alur utama

### 4.1 Masuk dan hari pertama

1. Murid masuk dengan email dan kata sandi di `/login` (2FA bila diaktifkan).
2. Dashboard membaca peran sendiri (`useOwnRole`) dan menampilkan ruang murid.
3. Murid mengetuk **Buka materi** atau **Lihat tugasku**.
4. Sesi berakhir sendiri setelah 30 menit tanpa aktivitas. Ini penting karena banyak murid memakai HP keluarga ([M-04](KASUS_TEPI_PERAN.md#murid)).

### 4.2 Tugas: dari terbit sampai umpan balik

Ini alur murid yang paling penting dan satu-satunya yang menulis data belajar.

```mermaid
sequenceDiagram
  actor G as Guru
  participant DB as PostgreSQL
  actor M as Murid
  actor W as Wali
  G->>DB: terbitkan tugas (class_materials draft -> published)
  DB-->>M: notifikasi penting "Tugas baru"
  DB-->>W: notifikasi yang sama (student_audience)
  M->>DB: buka /tugas, baca tugas kelasnya
  M->>DB: insert task_submissions (task_id, answer)
  Note over DB: guard_task_submission:<br/>tugas terbit, jenis task,<br/>murid aktif di kelas aktif,<br/>due_on >= hari ini (Asia/Jakarta)<br/>nama diisi dari registri
  DB-->>M: jawaban tersimpan, form hilang
  G->>DB: tulis umpan balik (draft)
  G->>DB: terbitkan umpan balik
  DB-->>M: notifikasi "Umpan balik tugas tersedia"
  M->>DB: baca umpan balik terbit
```

Aturan yang ditegakkan database:

| Aturan | Penegak | Perilaku di layar |
| --- | --- | --- |
| Jawaban teks 1–12.000 karakter, bukan spasi saja | CHECK `answer` | Tombol **Kirim jawaban** mati selama isian kosong; `maxLength` 12.000 |
| Satu jawaban per murid per tugas | `unique(task_id, student_id)` | Galat `23505` dianggap "sudah terkirim": halaman memuat ulang dan menampilkan jawaban yang ada |
| Hanya sebelum atau pada hari tenggat | Trigger, tanggal Asia/Jakarta | Setelah tenggat form diganti tulisan "Tenggat pengumpulan sudah lewat." |
| Hanya tugas terbit di kelas aktifnya | Trigger, `42501` | Tugas kelas lain tidak pernah tampil ([M-06](KASUS_TEPI_PERAN.md#murid)) |
| Murid tidak bisa memalsukan identitas | Kolom `student_id`, `student_name`, `submitted_by` tidak diberi grant; trigger mengisinya dari `auth.uid()` | |
| Jawaban tidak bisa diubah | Tidak ada grant `update`/`delete` | Kalimat "Jawaban yang terkirim tidak dapat diubah." di atas tombol |
| Umpan balik draf tidak terbaca murid | Kebijakan `task_feedback`: `status = 'published'` dan `can_read_student_feedback` | Murid hanya melihat umpan balik yang sudah terbit (D2) |

Jaringan putus saat mengirim: bila jawaban tidak terkonfirmasi, form dikunci dan muncul *"Jawaban belum dikonfirmasi. Muat ulang untuk memeriksa status pengiriman."* Murid memuat ulang; bila jawaban sudah sampai, jawaban itu tampil; bila belum, form terbuka lagi. Karena ada `unique`, kiriman ganda tidak mungkin terjadi.

### 4.3 Materi dan jadwal

- `/materi` menampilkan materi `published` di kelas aktif murid, termasuk lampiran dari bucket privat `class-material-files` yang mengikuti izin baris materinya. Draf dan arsip tidak tampil.
- `/jadwal` menampilkan jadwal kelas murid. Murid tidak bisa mengusulkan perubahan.

### 4.4 Asesmen dan nilai

```mermaid
flowchart LR
  G[Guru buat asesmen<br/>draft] --> R[Roster dibuat otomatis<br/>dari murid aktif kelas]
  R --> N[Guru isi nilai]
  N --> T[Guru terbitkan]
  T --> NT[Notifikasi ke murid<br/>dan wali]
  NT --> M[Murid melihat<br/>nilai sendiri]
  T --> K[Koreksi setelah terbit<br/>wajib beralasan]
  K --> M
```

Murid hanya membaca baris `assessment_results` miliknya pada asesmen yang sudah terbit ([M-05](KASUS_TEPI_PERAN.md#murid)). Nilai kosong berbeda dari nilai 0 dan ditampilkan berbeda.

### 4.5 Kehadiran

`/absensi` untuk murid hanya membaca catatan dirinya sendiri: tanggal, kelas, status (`Hadir`, `Sakit`, `Izin`, `Alpa`, atau **belum diisi** bila `NULL`). Impor Excel dan riwayat perubahan disembunyikan untuk murid (`!isStudent(role)` di `Attendance.tsx`). Koreksi dilakukan guru; laporan ketidakhadiran dikirim wali, bukan murid.

### 4.6 7 Kebiasaan Anak Indonesia Hebat

Ada dua hal berbeda yang perlu dibedakan:

| Bagian | Sifat | Tersimpan? |
| --- | --- | --- |
| Daftar centang di dashboard murid | Pengingat pribadi selama halaman terbuka | **Tidak**. Hilang saat halaman ditutup; catatan di bawahnya menjelaskan ini |
| `/kebiasaan` | Catatan resmi yang diisi wali dan divalidasi guru | Ya, `habit_records`; murid hanya membaca |

**Keputusan:** apakah murid kelas atas (4–6) boleh mengisi sendiri kebiasaannya sebagai draf yang lalu dikonfirmasi wali? Saat ini tidak; RBAC memberi hak isi hanya kepada wali. **Usulan** jangka pendek: daftar centang di dashboard disimpan di perangkat per tanggal, supaya murid tidak merasa kerjanya hilang.

### 4.7 Pengajuan perubahan data

```mermaid
stateDiagram-v2
  direction LR
  [*] --> submitted: murid ajukan<br/>(nama / kelas / lainnya + alasan)
  submitted --> cancelled: murid batalkan
  submitted --> approved: admin setuju
  submitted --> rejected: admin tolak + catatan
  approved --> [*]: nama -> registri langsung diperbarui<br/>kelas / lainnya -> admin ubah manual
  rejected --> [*]
  cancelled --> [*]
```

| Aturan | Nilai |
| --- | --- |
| Jenis data | `name`, `class`, `other` |
| Nilai yang diminta | 1–300 karakter; untuk nama paling panjang 120 dan harus berbeda dari nama sekarang |
| Alasan | 5–500 karakter, wajib |
| Pengajuan terbuka | Satu per jenis data (indeks unik parsial pada `status = 'submitted'`) |
| Snapshot | Nilai sekarang (nama atau nama kelas aktif) disimpan saat mengajukan |
| Dua tab bersamaan | Pembatalan memakai `expected_revision`; revisi basi ditolak `40001` |
| Notifikasi | Pengajuan baru ke semua administrator; keputusan ke murid. Isi umum, tanpa nama atau nilai |
| Jejak | Setiap aksi tercatat di `student_data_change_events` dan tampil di audit |

Nama baru yang disetujui tidak mengubah snapshot nama di catatan lama (absensi, nilai, jawaban) supaya histori utuh ([M-07](KASUS_TEPI_PERAN.md#murid)).

### 4.8 Notifikasi yang diterima murid

Penerima dihitung oleh `school_private.student_audience(student_id)`: akun murid aktif yang tertaut ke registri aktif, ditambah wali dengan relasi terverifikasi. Jadi murid dan wali menerima kabar yang sama.

| Kejadian | Judul | Prioritas |
| --- | --- | --- |
| Guru menerbitkan tugas | Tugas baru | Penting |
| Guru menerbitkan materi | Materi baru | Normal |
| Guru menerbitkan umpan balik | Umpan balik tugas tersedia | Normal |
| Guru menerbitkan asesmen | (notifikasi asesmen terbit) | Normal |
| Catatan kebiasaan berubah atau divalidasi | (notifikasi kebiasaan) | Normal |
| Admin memutuskan pengajuan perubahan data | Keputusan pengajuan | Normal |

Notifikasi hanya berisi petunjuk umum dan tautan. Halaman tujuan memeriksa izin lagi, sehingga notifikasi lama tidak membuka data yang aksesnya sudah dicabut.

## 5. Desain data

```mermaid
erDiagram
  profiles ||--o| students : "profile_id (tautan akun)"
  students ||--o{ class_enrollments : "maks 1 aktif per tahun"
  school_classes ||--o{ class_enrollments : ""
  school_classes ||--o{ class_materials : "materi & tugas"
  class_materials ||--o{ task_submissions : "kind = task"
  students ||--o{ task_submissions : ""
  task_submissions ||--o| task_feedback : ""
  students ||--o{ assessment_results : ""
  students ||--o{ attendance_records : ""
  students ||--o{ habit_records : "unik per tanggal"
  students ||--o{ student_data_change_requests : ""
  students ||--o{ parent_student_relationships : "wali terverifikasi"
  profiles ||--o{ notifications : ""
```

Prinsip yang berlaku untuk murid:

- **Satu kunci identitas.** Semua kebijakan murid berangkat dari `students.profile_id = auth.uid()` dan `students.is_active`. Mencabut tautan atau menonaktifkan registri langsung menutup semua akses.
- **Snapshot nama.** `student_name` (dan `student_code`) disalin ke catatan absensi, nilai, jawaban, dan umpan balik saat baris dibuat.
- **UUID registri tetap lintas tahun.** Naik kelas berarti keanggotaan baru, bukan murid baru ([S-01](SKENARIO_LINTAS_PERAN.md#s-01-pergantian-tahun-ajaran-dan-kenaikan-kelas)).

## 6. Matriks akses murid

| Data | Baca | Tulis | Mekanisme |
| --- | --- | --- | --- |
| `students` (registri) | Baris sendiri | Tidak (lewat pengajuan) | Kebijakan `people_read` |
| `class_materials` | Terbit, kelas aktif sendiri | Tidak | Kebijakan materi + keanggotaan aktif |
| `task_submissions` | Milik sendiri | Insert sekali (`task_id`, `answer`) | Grant kolom + trigger `guard_task_submission` |
| `task_feedback` | Terbit, milik sendiri | Tidak | `can_read_student_feedback` |
| `assessments` / `assessment_results` | Terbit, baris sendiri | Tidak | `can_read_student_feedback` |
| `attendance_records` | Baris sendiri | Tidak | Kebijakan absensi peran `student` |
| `lesson_schedules` | Jadwal aktif kelas sendiri | Tidak | `lesson_schedules_read` lewat `can_read_class_material` |
| `habit_records` | Milik sendiri | Tidak | `can_read_habits` (peran murid ditambahkan di `20261118000100`) |
| `student_data_change_requests` | Milik sendiri | Lewat RPC submit/cancel | RPC security definer |
| `student_data_change_events` | Tidak | Tidak | Hanya admin dan kepala sekolah |
| `notifications` | Milik sendiri | Tandai dibaca | `notifications_read_own` + RPC `mark_notification_read` |
| Komunikasi, dokumen, jurnal, modul ajar, supervisi, audit | Tidak | Tidak | Tidak ada kebijakan untuk `student` |

Fungsi di `src/utils/permissions.ts` (`canReadLearning`, `canRequestDataChange`, dan lainnya) hanya menyembunyikan menu. Penegaknya tetap RLS.

## 7. Galat dan pesan untuk murid

| Kode | Kapan | Pesan yang disarankan (sapaan *kamu*) |
| --- | --- | --- |
| `42501` | Tugas sudah ditutup, bukan kelasmu, akun belum tertaut | "Tugas ini tidak bisa dikirim. Periksa tenggatnya atau tanya gurumu." |
| `23505` | Jawaban sudah pernah terkirim | Tidak perlu pesan: muat ulang dan tampilkan jawaban yang ada |
| `22023` | Isian pengajuan tidak valid, nama sama dengan sekarang | "Periksa lagi isianmu. Alasan minimal 5 huruf." |
| `40001` | Pengajuan sudah berubah di tab lain | "Data ini baru saja berubah. Muat ulang halaman." |
| Jaringan | Kiriman tidak terkonfirmasi | "Jawaban belum dikonfirmasi. Muat ulang untuk memeriksa." (sudah ada) |

## 8. Prinsip tampilan murid

Mengacu ke [panduan persona](../PANDUAN_PERSONA_RUANG.md):

1. Sapa dengan *kamu*, kalimat pendek, tanpa istilah administrasi ("tugasku", bukan "pengumpulan").
2. Satu tindakan utama per layar, tombol besar yang mudah diketuk di HP.
3. Ikon selalu ditemani teks, karena murid kelas 1–2 dibantu membaca oleh wali ([M-03](KASUS_TEPI_PERAN.md#murid)).
4. Kosong harus menjelaskan sebabnya dan langkah berikutnya, tidak hanya "tidak ada data".
5. Tindakan yang tidak bisa dibatalkan (kirim jawaban) diberi peringatan tepat sebelum tombol.

## 9. Celah dan usulan prioritas

| Prioritas | Kode | Masalah | Usulan |
| --- | --- | --- | --- |
| Tinggi | MU-01 | Akun belum tertaut atau belum berkelas tampil sama dengan "belum ada tugas" | Pemeriksaan kesiapan di dashboard (bagian 2) |
| Tinggi | M-01 | Salah kirim jawaban tidak bisa diperbaiki | **Keputusan**: izinkan kirim ulang sebelum tenggat (ganti `insert` dengan RPC yang menyimpan versi) atau tetap sekali kirim |
| Sedang | M-02 | Terlambat sehari langsung ditolak | **Keputusan**: jalur "terlambat" yang ditandai dan dapat dibuka guru per tugas |
| Sedang | MU-02 | Jawaban hanya teks, padahal tugas SD sering berupa foto hasil kerja | Lampiran foto di bucket privat dengan izin mengikuti `task_submissions` |
| Sedang | MU-03 | Dashboard belum menunjukkan tugas yang tenggatnya dekat dan belum dikerjakan | Kartu "Tugas yang belum kamu kirim" diurutkan menurut tenggat |
| Sedang | M-04 | HP keluarga dipakai bergantian dengan wali | Tombol ganti akun yang jelas di header |
| Rendah | MU-04 | Centang kebiasaan di dashboard hilang saat halaman ditutup | Simpan di perangkat per tanggal (bagian 4.6) |
| Rendah | M-08 | Tugas tahun lalu tidak tampil setelah naik kelas | **Keputusan**: arsip "kelas sebelumnya" baca saja, bergantung pada alur kenaikan [S-01](SKENARIO_LINTAS_PERAN.md#s-01-pergantian-tahun-ajaran-dan-kenaikan-kelas) |

Kode `MU-xx` baru di dokumen ini. Bila diterima, pindahkan ke tabel Murid di [KASUS_TEPI_PERAN](KASUS_TEPI_PERAN.md#murid).
