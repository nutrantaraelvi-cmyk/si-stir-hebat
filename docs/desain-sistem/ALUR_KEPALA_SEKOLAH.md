# Alur dan desain sistem kepala sekolah

Bagian dari [desain sistem](README.md). Disusun 22 Desember 2026 dari kode (`src/app/dashboard/PrincipalWorkspace.tsx`, `src/features/*`) dan migrasi di `supabase/migrations/`. Dokumen ini memperdalam [bagian kepala sekolah di ALUR_PER_PERAN](ALUR_PER_PERAN.md#2-kepala-sekolah-si-nakhoda) dan [kasus tepi K-01 sampai K-09](KASUS_TEPI_PERAN.md#kepala-sekolah).

Label status sama dengan [README](README.md#cara-membaca-status): **Ada**, **Celah**, **Keputusan**, **Usulan**.

## 1. Peran dalam satu kalimat

Kepala sekolah (`profiles.role = 'principal'`, persona *Si Nakhoda*) adalah **satu-satunya penyetuju akademik**. Ia memutuskan pengajuan guru, menjalankan supervisi, dan memantau sekolah. Ia tidak mengurus akun, data master, atau jadwal (itu admin), dan tidak mengisi data kelas (itu guru).

| Kepala sekolah boleh | Kepala sekolah tidak boleh |
| --- | --- |
| Menyetujui, mengembalikan, dan mengarsipkan modul ajar dan dokumen sekolah | Mengubah isi modul atau dokumen (judul, tujuan, berkas) |
| Menyetujui atau menolak koreksi absensi guru | Check-in/out sebagai guru (`canCheckInTeacherAttendance` hanya guru) |
| Membuat dan menjalankan supervisi untuk guru aktif | Memundurkan tahap supervisi atau mengubahnya setelah terbit |
| Memutuskan permintaan penghapusan data | Melaksanakan penghapusan (itu admin, `execute_deletion_request`) |
| Membaca ringkasan sekolah, rekap absensi, asesmen, audit log | Membaca draf umpan balik tugas (D2) dan percakapan guru–wali (PD-04) |
| Menulis dan menerbitkan pengumuman | Menetapkan peran, menautkan akun, mengubah jadwal |

## 2. Peta kerja

```mermaid
flowchart TD
  M[Masuk + 2FA bila aktif] --> D[Dashboard: Ruang kepemimpinan sekolah]
  D --> Q{Ada yang menunggu<br/>keputusan?}
  Q -- ya --> K[Antrean keputusan]
  K --> K1[Modul ajar submitted]
  K --> K2[Dokumen submitted]
  K --> K3[Koreksi absensi guru pending]
  K --> K4[Permintaan penghapusan pending]
  Q -- tidak --> S
  K1 & K2 & K3 & K4 --> S[Supervisi akademik<br/>sesi berjalan]
  S --> P[Pemantauan<br/>absensi, jurnal, asesmen, kebiasaan]
  P --> A[Audit log]
  A --> I[Pengumuman]
```

Urutan ini mengikuti prinsip dashboard: **yang menunggu keputusan lebih dulu**, karena setiap pengajuan yang tertahan menahan pekerjaan guru atau admin.

## 3. Alur keputusan

Keempat alur memakai pola yang sama: pengaju mengirim, kepala sekolah memutuskan, keputusan tercatat di tabel event, dan pengaju mendapat notifikasi. Bedanya ada di aturan catatan dan siapa yang dikunci.

### 3.1 Modul ajar

```mermaid
stateDiagram-v2
  direction LR
  [*] --> draft: guru menyusun
  draft --> submitted: guru mengajukan
  returned --> submitted: guru mengajukan ulang
  submitted --> approved: kepsek setuju
  submitted --> returned: kepsek kembalikan<br/>catatan min. 5 karakter
  approved --> archived: kepsek arsipkan
  archived --> [*]
```

| Aspek | Perilaku | Status |
| --- | --- | --- |
| Penegakan | Trigger `guard_teaching_module_update`: kepala sekolah hanya boleh mengubah `status` dan `review_note`; judul, tujuan, kegiatan harus sama | **Ada** |
| Catatan | Wajib minimal 5 karakter saat mengembalikan; opsional saat menyetujui | **Ada** |
| Jejak | `teaching_module_events` mencatat setiap perpindahan status beserta catatan | **Ada** |
| Notifikasi | Semua kepala sekolah diberi tahu saat `submitted`; guru diberi tahu saat `approved`/`returned` | **Ada** |
| Konflik | Dua kepala sekolah memutuskan bersamaan: revisi basi ditolak (`40001`) | **Ada** |

### 3.2 Dokumen sekolah

Sama dengan modul ajar, dengan nama status `needs_revision` di tempat `returned`, dan versi berkas yang tersimpan per unggahan.

```mermaid
sequenceDiagram
  actor G as Guru
  participant DB as PostgreSQL
  actor K as Kepala sekolah
  G->>DB: Unggah versi + ajukan (submitted)
  DB-->>K: Notifikasi "Dokumen menunggu tinjauan"
  K->>DB: Unduh versi aktif dan versi lama (Storage privat)
  alt Layak
    K->>DB: approved
  else Perlu perbaikan
    K->>DB: needs_revision + catatan >= 5 karakter
    G->>DB: Unggah versi baru, ajukan ulang
  end
  DB-->>G: Notifikasi "Status dokumen diperbarui"
```

Admin boleh memperbaiki data teknis dokumen tanpa mengubah status (`guard_school_document_update`), sehingga admin tidak bisa menyetujui diam-diam. **Ada.**

### 3.3 Koreksi absensi guru

```mermaid
stateDiagram-v2
  direction LR
  [*] --> pending: guru mengajukan<br/>jam masuk/keluar baru + alasan
  pending --> approved: kepsek setuju<br/>jam di teacher_attendance diganti
  pending --> rejected: kepsek tolak<br/>jam lama tetap
```

| Aspek | Perilaku | Status |
| --- | --- | --- |
| Penegakan | RPC `review_teacher_attendance_correction(target_id, expected_revision, decision, note)` menolak selain `principal` (`42501`) | **Ada** |
| Atomik | Penggantian jam, perubahan status koreksi, dan event `correction_approved`/`correction_rejected` dalam satu transaksi | **Ada** |
| Konflik | `expected_revision` basi atau koreksi sudah diputuskan: `40001` | **Ada** |
| Catatan | Saat menolak wajib minimal 5 karakter (`22023`), saat menyetujui opsional; paling banyak 1000 | **Siap** di `ai/claude-desain-sistem-db` (`20261231100100`), belum di produksi |
| Notifikasi | Kepala sekolah saat diajukan, guru saat diputuskan | **Ada** |

### 3.4 Permintaan penghapusan data

```mermaid
sequenceDiagram
  actor A as Admin
  participant DB as PostgreSQL
  actor K as Kepala sekolah
  A->>DB: Insert deletion_requests (pending)<br/>subjek, deskripsi, alasan
  DB-->>K: notifikasi penting "Permintaan penghapusan"
  K->>DB: decide_deletion_request(id, setuju?, catatan 3..2000)
  DB-->>A: notifikasi keputusan
  A->>DB: execute_deletion_request(id, catatan) bila approved
```

| Aspek | Perilaku | Status |
| --- | --- | --- |
| Database | Tabel, RLS baca admin dan kepala sekolah, RPC putuskan dan laksanakan, CHECK konsistensi status | **Ada** (`20261121090000_school_configuration.sql`) |
| Layar | `/penghapusan-data`: admin mengajukan dan mencatat pelaksanaan, kepala sekolah memutuskan | **Ada** |
| Notifikasi | Trigger pada `deletion_requests` (`20261223090000_deletion_request_notifications.sql`) | **Ada** |
| Pelaksanaan | `executed` hanya catatan; penghapusan sebenarnya dilakukan manual sesuai [prosedur retensi](../PROSEDUR_RETENSI_OPERATOR.md) | **Ada** (sengaja) |

## 4. Supervisi akademik

Supervisi adalah satu-satunya alur yang **dimulai** oleh kepala sekolah, bukan menunggu pengajuan.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> T1: buat sesi untuk guru aktif<br/>tanggal + fokus
  T1 --> T2: isi persiapan
  T2 --> T3: skor perencanaan, pelaksanaan,<br/>asesmen (1-4) + catatan observasi
  T3 --> T4: refleksi, umpan balik,<br/>rencana tindak lanjut, target tanggal
  state T4 {
    [*] --> planned
    planned --> in_progress
    in_progress --> complete: evaluasi tindak lanjut wajib
  }
  T4 --> Terbit: complete + sudah disimpan
  Terbit --> [*]: baris terkunci,<br/>guru diberi tahu
```

T1 Pra-Observasi, T2 Observasi, T3 Pasca-Observasi, T4 Tindak Lanjut.

| Aturan (`guard_academic_supervision`) | Status |
| --- | --- |
| Tahap hanya maju satu langkah, tidak bisa mundur atau loncat | **Ada** |
| Syarat isi per tahap dicek di database, bukan hanya di formulir | **Ada** |
| `follow_up_status` hanya boleh berubah di tahap 4; `complete` wajib berisi evaluasi | **Ada** |
| Terbit hanya bila tahap 4, tindak lanjut `complete`, dan tidak ada perubahan lain dalam simpanan yang sama | **Ada** |
| Setelah terbit, baris dan bukti terkunci; guru yang disupervisi baru bisa membaca | **Ada** |
| Bukti tahap 4 di bucket `supervision-evidence` mengikuti izin baris induk | **Ada** |
| Rekap CSV (`SupervisionReport`) | **Ada** |

**Masalah desain yang perlu diputuskan (K-10, baru):** karena terbit mensyaratkan tindak lanjut `complete`, guru **tidak bisa membaca umpan balik dan rencana tindak lanjut selama masa tindak lanjut berjalan**. Padahal guru yang harus melaksanakannya. Dalam praktik, kepala sekolah harus menyampaikannya di luar aplikasi.

| Opsi | Akibat |
| --- | --- |
| A. Biarkan | Sederhana, tetapi tindak lanjut terjadi di luar sistem |
| B. Terbit dua kali: *hasil observasi* terbit di tahap 4 (`planned`), *evaluasi tindak lanjut* terbit saat `complete` | Guru membaca umpan balik tepat waktu. Perlu kolom `feedback_published_at` dan perubahan trigger, policy, dan notifikasi |
| C. Guru boleh membaca sejak tahap 4 tanpa kolom baru | Lebih kecil, tetapi kepala sekolah kehilangan kendali kapan umpan balik terlihat |

**Usulan:** opsi B. Ini **Keputusan** pemilik bersama kepala sekolah.

K-02 (salah terbit, tidak bisa dibatalkan) tetap berlaku. Usulan sebelumnya: catatan koreksi sebagai event tambahan.

## 5. Pemantauan

| Yang dipantau | Rute | Sumber dan batas | Status |
| --- | --- | --- | --- |
| Ringkasan sekolah | `/dashboard`, `/sekolah` | RPC `dashboard_overview()`: jumlah murid, guru, kelas aktif; sesi supervisi per tahap; modul `submitted`/`returned`; pengumuman | **Ada** |
| Kehadiran murid | `/absensi` | Baca semua kelas | **Ada** |
| Kehadiran guru | `/absensi-guru` | Baca semua guru + antrean koreksi | **Ada** |
| Jurnal mengajar | `/jurnal` | Baca | **Ada**, belum ditautkan dari ruang kepala sekolah |
| Asesmen | `/asesmen` | Baca yang sudah terbit (D31 no. 22) | **Ada**, belum ditautkan. Di produksi draf masih terbaca sampai `20261231100000` dari `ai/claude-desain-sistem-db` diterapkan |
| 7 Kebiasaan | `/kebiasaan` | Baca rekap tanpa peringkat (D6) | **Ada**, belum ditautkan |
| Laporan ketidakhadiran wali | `/laporan-ketidakhadiran` | Baca; keputusan tetap di guru kelas | **Ada** |
| Audit log | `/audit` | View `audit_log` gabungan | **Ada**, belum ditautkan dari ruang kepala sekolah |

## 6. Desain layar ruang kepala sekolah

### 6.1 Keadaan sekarang

`PrincipalWorkspace` menampilkan sambutan, pintasan pribadi, dan empat kelompok tautan: *Kepemimpinan pembelajaran* (supervisi, modul, dokumen), *Pemantauan sekolah* (absensi murid, absensi guru, jadwal, laporan wali), *Informasi sekolah*, dan *Akun*. Di atasnya `Dashboard.tsx` menampilkan ringkasan dari `dashboard_overview()`.

Kekurangannya: angka yang ditampilkan hanya modul ajar. Dokumen, koreksi absensi, dan permintaan penghapusan yang menunggu tidak terlihat tanpa membuka halamannya satu per satu, dan tidak ada tanda pengajuan yang sudah lama menunggu (K-08).

### 6.2 Usulan: meja keputusan

```text
+---------------------------------------------------------------+
| Menunggu keputusan Bapak/Ibu                                  |
|                                                               |
|  Modul ajar        3   terlama 9 hari  [!]     Tinjau  ->     |
|  Dokumen sekolah   1   terlama 2 hari          Tinjau  ->     |
|  Koreksi absensi   2   terlama 1 hari          Tinjau  ->     |
|  Penghapusan data  0                                          |
+---------------------------------------------------------------+
| Supervisi berjalan                                            |
|  Pra 1 | Observasi 2 | Pasca 0 | Tindak lanjut 3 (1 lewat     |
|  target)                                    Buka supervisi -> |
+---------------------------------------------------------------+
| Pemantauan: Absensi murid | Absensi guru | Jurnal | Asesmen | |
|             Kebiasaan | Laporan wali | Audit log              |
+---------------------------------------------------------------+
```

Aturan tampilan:

1. Baris dengan nol pengajuan tetap tampil dan bertuliskan nol, supaya kepala sekolah tahu tidak ada yang tertinggal. Gagal memuat tampil sebagai pesan galat, **bukan** nol (prinsip 6).
2. Tanda `[!]` untuk pengajuan yang menunggu lebih dari 7 hari (ambang ini **Keputusan**).
3. Tindak lanjut supervisi yang melewati `target_on` dan belum `complete` dihitung terpisah.
4. Setiap baris membuka halaman tujuan dengan filter status yang sesuai; halaman tujuan tetap memeriksa izin sendiri.
5. Sapaan *Bapak/Ibu* ([panduan persona](../PANDUAN_PERSONA_RUANG.md)).

### 6.3 Kontrak data

**Siap** di `ai/claude-desain-sistem-db` (`20261231100200`), belum di produksi: RPC `principal_queue()` khusus `principal`, dengan bentuk:

```json
{
  "queue": {
    "teaching_modules":   { "pending": 3, "oldest_at": "2026-12-13T07:10:00Z" },
    "school_documents":   { "pending": 1, "oldest_at": "2026-12-20T02:00:00Z" },
    "teacher_attendance_corrections": { "pending": 2, "oldest_at": "2026-12-21T09:30:00Z" },
    "deletion_requests":  { "pending": 0, "oldest_at": null }
  },
  "supervision": {
    "stages": { "1": 1, "2": 2, "3": 0, "4": 3 },
    "follow_up_overdue": 1
  }
}
```

Hanya angka dan waktu, tanpa nama guru atau isi pengajuan, sama seperti ringkasan sekarang. Fungsinya `security invoker`: kepala sekolah sudah boleh membaca semua tabel ini lewat RLS, jadi tidak perlu hak pemilik. Peran lain, termasuk admin, ditolak `42501` karena bukan penyetuju. `oldest_at` modul dan dokumen diambil dari riwayat pengajuan, bukan `updated_at`, supaya tidak bergeser saat admin merapikan metadata. `stages` hanya menghitung supervisi yang belum terbit.

## 7. Notifikasi untuk kepala sekolah

| Kejadian | Penerima | Prioritas | Status |
| --- | --- | --- | --- |
| Modul ajar diajukan | Semua `principal` | important | **Ada** |
| Dokumen diajukan | Semua `principal` | important | **Ada** |
| Koreksi absensi guru diajukan | Semua `principal` kecuali pengaju | important | **Ada** |
| Pengumuman terbit | Semua peran kecuali penulis | normal | **Ada** |
| Permintaan penghapusan dibuat | Semua `principal` | important | **Ada** |
| Pengajuan menunggu lebih dari 7 hari | Semua `principal` | normal, sekali per pengajuan | **Usulan** (butuh `pg_cron` atau dihitung saat dashboard dibuka) |
| Target tindak lanjut supervisi terlewat | Kepala sekolah pembuat sesi | normal | **Usulan** |

Isi notifikasi tetap petunjuk umum tanpa nama atau isi pengajuan.

## 8. Kasus tepi tambahan

Melengkapi K-01 sampai K-09 di [KASUS_TEPI_PERAN](KASUS_TEPI_PERAN.md#kepala-sekolah).

| Kode | Situasi | Perilaku sistem | Status |
| --- | --- | --- | --- |
| K-10 | Guru perlu membaca umpan balik supervisi selama masa tindak lanjut | Tidak bisa sampai terbit | **Keputusan**, lihat bagian 4 |
| K-11 | Admin mengajukan penghapusan data, kepala sekolah tidak tahu | Layar `/penghapusan-data` dan notifikasi ke semua `principal` | **Ada**, lihat 3.4 |
| K-12 | Kepala sekolah menolak koreksi absensi tanpa alasan | Ditolak `22023`; formulir meminta alasan minimal 5 karakter | **Siap** di `ai/claude-desain-sistem-db`, belum di produksi |
| K-13 | Guru yang disupervisi dinonaktifkan sebelum terbit | Sesi tetap bisa dilanjutkan; setelah terbit guru tidak bisa membaca karena policy mensyaratkan `t.is_active` | **Ada**. **Usulan**: tampilkan peringatan di sesi bila guru sudah nonaktif |
| K-14 | Ada dua akun `principal` (wakil atau kepala lama) | Keduanya menerima semua notifikasi dan bisa memutuskan; konflik ditangani `40001` | **Ada**. Terkait K-06: tetapkan siapa yang aktif |
| K-15 | Kepala sekolah membuka `/audit` | Bisa membaca, dan tautannya ada di ruang kepala sekolah | **Ada**. **Usulan**: tinjau aksi admin tiap bulan (S-35) |
| K-16 | Akun kepala sekolah dibobol | Bisa menyetujui semua pengajuan | **Keputusan** S-32: wajibkan 2FA untuk `principal` |

## 9. Rencana implementasi bertahap

Setiap tahap bisa dirilis sendiri dan mengikuti alur TDD repo (tes PGlite untuk migrasi, tes komponen, lalu tes browser).

| Tahap | Isi | Perubahan | Perlu keputusan? |
| --- | --- | --- | --- |
| F1 | Tautkan `/audit`, `/jurnal`, `/kebiasaan`, `/sekolah` dari `PrincipalWorkspace`. `/asesmen` tidak ditautkan karena menu itu sengaja disembunyikan untuk kepala sekolah (temuan A-01) | Frontend saja | **Selesai** |
| F2 | Meja keputusan: RPC antrean (6.3) + blok di dashboard | Migrasi + frontend | RPC **siap** di `ai/claude-desain-sistem-db`. Blok di dashboard belum dibuat; ambang lama 7 hari (D31 no. 31) |
| F3 | Layar permintaan penghapusan: admin membuat dan mencatat pelaksanaan, kepala sekolah memutuskan; trigger notifikasi | Frontend + migrasi `20261223090000` | **Selesai**, migrasi sudah di produksi |
| F4 | Catatan wajib saat menolak koreksi absensi | Migrasi + formulir | **Selesai** di `ai/claude-desain-sistem-db`, belum di produksi (D31 no. 31) |
| F5 | Supervisi terbit dua tahap (opsi B) | Migrasi + frontend + notifikasi | Ya, pilih opsi A/B/C |
| F6 | Pengingat pengajuan lama dan target tindak lanjut terlewat | Migrasi, mungkin `pg_cron` | Ya, cara penjadwalan |
| F7 | Wajib 2FA dan prosedur serah terima kepala sekolah (K-06, K-16) | Auth + dokumen operasional | Ya |

F1 dan F3 sudah selesai, dan F4 selesai di branch. Berikutnya blok meja keputusan di dashboard (F2), setelah migrationnya diterapkan.

## 10. Keputusan yang diminta dari pemilik

1. **Supervisi (K-10):** opsi A, B, atau C di bagian 4.
2. **Ambang pengajuan lama:** diputuskan 7 hari (D31 no. 31).
3. **Catatan wajib saat menolak koreksi absensi (K-12):** diputuskan ya (D31 no. 31).
4. **Draf asesmen (PD-06):** diputuskan hanya yang terbit (D31 no. 22).
5. **Jumlah akun kepala sekolah (K-06, K-14):** satu aktif saja, atau boleh ada wakil dengan hak yang sama.
6. **2FA wajib untuk kepala sekolah (K-16).**
