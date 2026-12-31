# Database Blueprint SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: [Database Blueprint v1.0](../references/Database_Blueprint_SI_STIR_HEBAT.md). Arti status ada di [README](README.md#cara-membaca-status). Rincian teknis ada di [ARSITEKTUR_DATABASE.md](../ARSITEKTUR_DATABASE.md).

Keadaan di commit `8f7ea75`: 66 berkas migration, terakhir `20261226090000`, menghasilkan **57 tabel** `public` dan satu view `audit_log`. [GO_LIVE](../GO_LIVE_2027-01.md) mencatat semua versi sampai `20261226090000` terpasang di produksi pada 28 Desember, tetapi menulis jumlahnya 65. Selisih satu itu perlu dicocokkan dengan `supabase migration list`.

## Yang berubah dari Blueprint v1.0

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 4.1 | Tabel `user_roles`, satu akun banyak peran | `profiles.role`, satu akun satu peran | Migration, D31 no. 26 |
| 4.1 | Peran `staff` | Tidak ada | [RBAC_MATRIX.md](../RBAC_MATRIX.md) |
| 4.5 | QR Code, terlambat, dispensasi | Pencatatan manual, impor Excel, empat status | Kode, menunggu sekolah |
| 4.7 | Tujuh tabel `supervision_*` | `academic_supervisions` dan tabel peristiwanya | D30 |
| 7 | Delapan bucket | Empat bucket, semuanya privat | Migration |
| 8 | Impor data umum | Impor absensi siswa saja | Kode, belum diputuskan |
| 10 | Backup sesuai paket Supabase | Backup sendiri dengan `pg_dump` | D17 |

# 1. Pendahuluan dan tujuan

Enam tujuan Blueprint v1.0 tetap. Dokumen ini menjelaskan skema yang sudah ada, bukan rancangan untuk dibuat ulang.

# 2. Ruang lingkup dan prinsip

## 2.1 Prinsip

Delapan prinsip v1.0 tetap. Tambahan yang sudah dipakai di semua tabel mutasi:

- **`revision`** mendeteksi dua orang mengubah data yang sama (galat `40001`).
- **`request_id`** mencegah baris ganda bila permintaan dikirim ulang.
- **Tabel peristiwa** hanya bisa ditambah, tidak diubah.
- **Nonaktif, bukan hapus.** Histori dijaga dengan `is_active` dan salinan nama.

## 2.2 Teknologi

Supabase PostgreSQL, Auth, Storage, dan RLS. Pertukaran data dengan XLSX dan CSV. Hosting frontend di Cloudflare Workers (D15).

# 3. Arsitektur database

| Lapisan | Tanggung jawab |
| --- | --- |
| React + Vite | Tampilan, formulir, validasi awal |
| Supabase Auth | Identitas, sesi, verifikasi dua langkah |
| PostgREST | Baca dan tulis tabel sesuai RLS |
| Fungsi database (RPC) dan trigger | Aturan bisnis dan perubahan banyak tabel sekaligus |
| RLS | Batas baris per pengguna |
| Storage | Berkas privat |

Supabase Edge Functions tidak dipakai. Selain `public`, ada tiga skema: `school_private` (fungsi bantu), `school_gate` (pemeriksaan verifikasi dua langkah), dan `drift_archive` (arsip data lama, D12).

# 4. Domain data dan struktur tabel

## 4.1 Identity and Access Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `profiles` | `profiles` | Ada. Tidak menyimpan telepon dan avatar |
| `user_roles` | `profiles.role`, riwayat di `profile_role_changes` | Berubah |
| `school_settings` | `school_settings`, satu baris: nama, NPSN, alamat, WhatsApp | Berubah |
| (tambahan) | `account_relationship_events`, `account_identity_verifications` | Ada |

Nilai peran: `administrator`, `principal`, `teacher`, `student`, `parent`, dan `pending`.

## 4.2 School Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `academic_years`, `semesters`, `subjects` | Nama sama | Ada |
| `classes` | `school_classes` | Ada. Penanda wali kelas belum ada (D31 no. 25) |
| `teacher_assignments` | Nama sama | Ada |
| (tambahan) | `school_calendar_events`, `grading_settings` | Tabel ada, layarnya menyusul (D38) |

## 4.3 Student Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `students` | Nama sama: kode (boleh NISN), nama, status aktif, akun | Berubah. Tanggal lahir dan alamat tidak disimpan |
| `class_memberships` | `class_enrollments` | Ada |
| `parents` | Akun dengan peran `parent` di `profiles` | Berubah |
| `student_parent_relationships` | `parent_student_relationships` | Ada |
| (tambahan) | `student_data_change_requests`, `student_data_change_events` | Ada |

## 4.4 Teacher Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `teachers` | Nama sama: kode (boleh NIP), nama, status aktif, akun | Berubah. Status kepegawaian tidak disimpan |
| `teacher_journals` | `teaching_journals` | Ada |
| `teacher_tasks` | | Belum ada, belum diputuskan |

## 4.5 Attendance Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `attendance_sessions`, `attendance_records` | Nama sama | Ada |
| `attendance_corrections` | `attendance_changes` (riwayat koreksi siswa) | Berubah. Guru mengoreksi langsung dengan jejak |
| `attendance_import_batches` | `attendance_imports` | Ada |
| `attendance_export_logs` | | Belum ada |
| (tambahan) | `teacher_attendance`, `teacher_attendance_corrections`, `teacher_attendance_events`, `teacher_attendance_status_types` | Ada |
| (tambahan) | `guardian_absence_reports` | Ada |

Status siswa: `present`, `sick`, `excused`, `absent`, atau kosong bila belum diisi. QR Code, lokasi, serta status terlambat dan dispensasi belum ada dan **menunggu sekolah**. Satu kelas punya satu sesi per tanggal, dan satu murid punya satu catatan per sesi.

## 4.6 Learning Management

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `learning_modules` | `teaching_modules`, `teaching_module_events` | Berubah. Isi berupa teks |
| `learning_materials` dan tugas | `class_materials` dengan `kind` materi atau tugas | Berubah |
| `assessments`, `assessment_results` | Nama sama, riwayat di `assessment_result_events` | Ada |
| (tambahan) | `task_submissions`, `task_feedback`, `task_feedback_events` | Ada |
| (tambahan) | `lesson_schedules`, `lesson_schedule_events`, `schedule_proposals` | Ada |

## 4.7 Supervision Management

| Blueprint | Sekarang | Status |
| --- | --- | --- |
| `supervision_periods`, `supervision_assignments` | Guru dan jadwal di `academic_supervisions` | Berubah |
| `supervision_instruments`, `supervision_indicators` | Tiga aspek tetap: perencanaan, pelaksanaan, asesmen | Menunggu sekolah (D30) |
| `supervision_assessments`, `supervision_results` | Skor 1-4, catatan, dan rekomendasi di tabel yang sama | Berubah |
| `supervision_followups` | Rencana, target, dan status tindak lanjut di tabel yang sama | Berubah |

Riwayatnya ada di `academic_supervision_events`. Bila instrumen resmi diterima, instrumen berversi perlu migration baru agar hasil lama tetap terbaca dengan instrumen lamanya.

## 4.8 Student Development

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `habit_categories` | `habit_catalog` | Ada |
| `habit_records` | Nama sama, riwayat di `habit_events` | Ada |
| `student_development_reports` | | Belum ada |
| `student_achievements` | | Belum ada |

## 4.9 School Administration

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `school_documents` | Nama sama, ditambah `document_versions`, `document_reviews`, `document_categories`, `school_document_events` | Ada |
| `announcements` | Nama sama: judul, isi, status | Berubah. Sasaran peran atau kelas belum ada |
| `notifications` | Nama sama | Ada |
| (tambahan) | `communication_messages`, `teacher_document_types` | Ada |

Kategori dokumen: KSP, RKT, RKAS, SK, administrasi, dan lainnya.

## 4.10 System Monitoring and Integration

| Blueprint | Tabel sekarang | Status |
| --- | --- | --- |
| `audit_logs` | View `audit_log` yang menggabungkan tabel peristiwa, ditambah `security_audit_events` | Berubah |
| `system_settings` | | Belum ada. Pengaturan tersebar di tabel khusus |
| `import_batches`, `integration_logs` | | Belum ada, karena impor umum dan integrasi luar juga belum ada |
| (tambahan) | `retention_policies`, `deletion_requests` | Ada |

# 5. Relasi dan aturan integritas

## 5.1 Relasi utama

```mermaid
erDiagram
  profiles ||--o| teachers : "akun guru"
  profiles ||--o| students : "akun murid"
  profiles ||--o{ parent_student_relationships : "wali"
  students ||--o{ parent_student_relationships : "anak"
  academic_years ||--o{ semesters : memiliki
  academic_years ||--o{ school_classes : memiliki
  students ||--o{ class_enrollments : terdaftar
  school_classes ||--o{ class_enrollments : berisi
  teachers ||--o{ teacher_assignments : ditugaskan
  school_classes ||--o{ teacher_assignments : diajar
  subjects ||--o{ teacher_assignments : mapel
  school_classes ||--o{ attendance_sessions : harian
  attendance_sessions ||--o{ attendance_records : berisi
  assessments ||--o{ assessment_results : berisi
  teachers ||--o{ academic_supervisions : disupervisi
```

## 5.2 Standar integritas

Sepuluh standar v1.0 diterapkan. Penghapusan data hanya lewat `deletion_requests` yang disetujui kepala sekolah, lalu pelaksanaannya dicatat admin.

## 5.3 Validasi bisnis

| Aturan | Status |
| --- | --- |
| Tanggal akhir tahun ajaran sesudah tanggal mulai | Ada |
| Nilai tidak melebihi maksimum | Ada |
| Satu catatan kehadiran per murid per sesi | Ada |
| Satu kelas aktif per murid per tahun ajaran | Ada, indeks `enrollment_one_active_class_per_year` |
| Satu peran per akun | Ada, karena peran berupa satu kolom |
| Batas hari memakai WITA | Ada, `20261224100000_school_day_wita.sql` |

# 6. Keamanan, RBAC, dan RLS

Semua tabel `public` memakai RLS. Ringkasan per peran ada di [04-RBAC.md](04-RBAC.md), rinciannya di [RBAC_MATRIX.md](../RBAC_MATRIX.md).

## 6.1 Ketentuan keamanan

Sepuluh ketentuan v1.0 tetap. Tambahan: akun yang sudah mendaftarkan verifikasi dua langkah ditolak database sampai kode dimasukkan, dan jumlah catatan peristiwa login per akun dibatasi.

## 6.2 Contoh kebijakan RLS

Contoh SQL v1.0 membolehkan pengguna mengubah seluruh baris profilnya. Itu tidak dipakai, karena kolom `role` berada di tabel yang sama. Sekarang pengguna hanya boleh mengubah nama, dan peran hanya berubah lewat RPC `assign_school_role`. Contoh yang benar ada di folder `supabase/migrations/`.

# 7. Supabase Storage

| Bucket | Isi | Batas | Format |
| --- | --- | --- | --- |
| `school-documents` | Dokumen guru dan sekolah | 10 MiB | PDF, JPG, PNG, DOCX, XLSX |
| `class-material-files` | Lampiran materi dan tugas | 10 MiB | PDF, JPG, PNG, DOCX, PPTX, XLSX |
| `supervision-evidence` | Bukti tindak lanjut supervisi | 10 MiB | PDF, JPG, PNG |
| `absence-report-files` | Lampiran laporan ketidakhadiran | 5 MiB | PDF, JPG, PNG |

Bucket Blueprint yang tidak dibuat: foto profil, dokumen siswa, hasil ekspor, dan berkas impor. Ekspor dibuat di browser dan impor dibaca di browser, sehingga berkasnya tidak disimpan di server.

# 8. Integrasi Excel

## 8.1 Proses impor

Hanya untuk absensi siswa. Berkas dibaca di browser, divalidasi, dan ditampilkan sebagai pratinjau. Setelah dikonfirmasi, RPC `import_attendance` menyimpannya dalam satu transaksi dan mencatatnya di `attendance_imports`.

## 8.2 Proses ekspor

Data diambil dengan hak pengguna, lalu berkas dibuat di browser. Pencatatan setiap ekspor **Belum ada**.

# 9. Indeks dan optimasi

Indeks dibuat untuk kunci asing, saringan RLS, dan daftar per halaman. Pesan dan nilai masih diperiksa per baris oleh aturan aksesnya, sehingga perlu diuji ulang dengan volume satu tahun sebelum fase wali. Pemeriksaannya ada di [AUDIT_PERFORMA.md](../AUDIT_PERFORMA.md).

# 10. Backup dan pemulihan

- Supabase tetap paket Free tanpa backup otomatis (D17).
- Backup dibuat dengan `pg_dump` 17 dan diuji pulih di komputer pemilik.
- Target: kehilangan data paling banyak 24 jam, pulih dalam 4 jam (D33).
- Berkas Storage harus dicadangkan terpisah dari database.
- Prosedur: [OBSERVABILITAS_PEMULIHAN_BIAYA.md](../OBSERVABILITAS_PEMULIHAN_BIAYA.md).

# 11. Tahapan implementasi

Sembilan tahap v1.0 sudah dikerjakan, kecuali log integrasi. Perubahan berikutnya mengikuti aturan: berkas migration baru, tes database lulus, backup, baru diterapkan. Migration yang sudah terpasang tidak diubah.

# 12. Keputusan yang perlu dikonfirmasi

| No. | Topik | Jawaban |
| --- | --- | --- |
| 1 | Akun murid dan orang tua | Ya, masing-masing punya akun. Mulai pada fase 2 (D19) |
| 2 | Banyak peran per akun | Tidak. Guru yang juga wali sementara memakai dua akun (D31 no. 26) |
| 3 | Identitas siswa | Satu kolom kode yang unik, boleh diisi NISN. Login memakai email (D10) |
| 4 | Riwayat kelas | Keanggotaan lama dinonaktifkan. Kenaikan massal dan alumni belum ada |
| 5 | Metode kehadiran | Manual dan impor Excel. QR dan lokasi belum diputuskan sekolah |
| 6 | Template Excel | Ada untuk absensi siswa |
| 7 | Supervisi | Kepala sekolah menilai dan menerbitkan, guru terkait membaca setelah terbit |
| 8 | Nilai | Terlihat murid dan wali setelah diterbitkan guru |
| 9 | Dokumen | Guru mengunggah, kepala sekolah memutuskan, admin mengelola metadata |
| 10 | Retensi | D5 dan D32, lihat [01-PRD.md](01-PRD.md) bagian 7 |

# 13. Kriteria penerimaan

| Kriteria | Status |
| --- | --- |
| Tabel utama, kunci, dan constraint | Ada |
| Relasi dan riwayat kelas | Ada |
| Kehadiran tanpa duplikasi | Ada |
| Asesmen per murid, kelas, dan mapel | Ada |
| Supervisi per indikator | Menunggu sekolah |
| RLS di semua tabel, diuji per peran | Ada, diuji di PGlite |
| Kebijakan Storage | Ada |
| Impor dan ekspor tercatat | Sebagian, ekspor belum |
| Audit tanpa rahasia autentikasi | Ada |
| Backup dan pemulihan diuji | Skrip lulus di database tiruan. Backup produksi pertama dicek di [GO_LIVE](../GO_LIVE_2027-01.md) |

# 14. Penutup

PostgreSQL tetap satu-satunya sumber data. Setiap tabel baru harus datang bersama RLS, tes untuk peran yang berhak dan yang ditolak, serta catatan di [ARSITEKTUR_DATABASE.md](../ARSITEKTUR_DATABASE.md).
