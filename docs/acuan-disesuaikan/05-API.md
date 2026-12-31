# API Specification SI STIR HEBAT, edisi proyek

Edisi 31 Desember 2026. Sumber: API Specification, bagian "Cakupan Informasi", dari pemilik. Teks aslinya belum ada di `references/`. Arti status ada di [README](README.md#cara-membaca-status). Bentuk permintaan dan respons per modul ada di [API_CONTRACT.md](../API_CONTRACT.md).

## Yang berubah dari dokumen sumber

| Bagian | Semula | Sekarang | Dasar |
| --- | --- | --- | --- |
| 2.1 | REST API dan Edge Functions | PostgREST dan fungsi database (RPC). Edge Functions tidak dipakai | Kode |
| 2.3 A | Pemulihan kata sandi | Tautan lewat email, butuh SMTP | D10, D18 |
| 2.3 B | Kelola status akun | Aktivasi dan pencabutan sesi. Penonaktifan akun belum ada | |
| 2.3 F | Import dan export kehadiran | Import siswa saja, export siswa | |
| 2.3 N | Reporting API | Laporan disusun di browser dari data yang boleh dibaca | |
| 2.6 | Vercel / Cloudflare | Cloudflare Workers | D15 |

# 2.1 Gambaran umum

Aplikasi tidak punya server API sendiri. Browser memanggil Supabase langsung dengan `@supabase/supabase-js`, dan database menentukan apa yang boleh dibaca atau diubah.

```mermaid
flowchart LR
  A[React di browser] -->|email dan sandi| B[Supabase Auth]
  A -->|baca dan tulis tabel| C[PostgREST]
  A -->|aturan bisnis| D[RPC PostgreSQL]
  A -->|berkas| E[Storage privat]
  C --> F[(PostgreSQL + RLS)]
  D --> F
  E --> F
```

# 2.2 Tujuan

Sepuluh tujuan dokumen sumber tetap. "Standar endpoint" diartikan sebagai konvensi berikut.

| Hal | Konvensi |
| --- | --- |
| Baca daftar | Tabel lewat PostgREST, paling banyak 25 baris per halaman, halaman dimulai dari 0, dengan penanda `hasMore` |
| Ubah satu baris | Sertakan `revision` yang terakhir dibaca. Bila nol baris berubah, data sudah diubah orang lain |
| Ubah beberapa tabel | RPC, dalam satu transaksi |
| Kirim ulang | `request_id` yang sama tidak membuat baris kedua |
| Masukan pengguna | Selalu sebagai parameter, tidak disusun menjadi teks kueri |

| Kode galat | Arti bagi pengguna |
| --- | --- |
| `40001` | Data sudah berubah, muat ulang |
| `42501` | Tidak berhak |
| `22023` | Isian tidak sah |
| `23505` | Data sudah ada |
| `23514` | Melanggar aturan data |
| `55000` | Status data tidak mengizinkan tindakan ini |

# 2.3 Ruang lingkup layanan

| API sumber | Tabel | RPC | Halaman | Status |
| --- | --- | --- | --- | --- |
| A. Authentication | Supabase Auth, `security_audit_events` | `record_auth_event` | `/login`, `/daftar`, `/lupa-kata-sandi`, `/kata-sandi` | Ada |
| B. User Management | `profiles`, `profile_role_changes`, `account_identity_verifications` | `list_pending_school_accounts`, `verify_school_account_identity`, `reset_school_account_verification`, `assign_school_role`, `find_school_account`, `admin_revoke_sessions` | `/akun-sekolah`, `/akun` | Berubah |
| C. Student Management | `students`, `parent_student_relationships`, `student_data_change_requests` | `set_account_relationship`, `submit_student_data_change`, `cancel_student_data_change`, `review_student_data_change` | `/sekolah`, `/tautan-akun`, `/perubahan-data` | Ada |
| D. Teacher Management | `teachers`, `teacher_assignments` | `set_account_relationship` | `/sekolah`, `/tautan-akun` | Ada |
| E. Class Management | `school_classes`, `class_enrollments`, `academic_years`, `semesters`, `subjects`, `lesson_schedules`, `schedule_proposals` | `save_lesson_schedule`, `propose_schedule`, `decide_schedule_proposal` | `/sekolah`, `/jadwal` | Ada |
| F. Attendance, siswa | `attendance_sessions`, `attendance_records`, `attendance_changes`, `attendance_imports` | `record_attendance`, `import_attendance` | `/absensi` | Ada |
| F. Attendance, guru | `teacher_attendance`, `teacher_attendance_corrections` | `record_teacher_attendance`, `request_teacher_attendance_correction`, `review_teacher_attendance_correction` | `/absensi-guru` | Ada |
| G. Teaching Module | `teaching_modules`, `teaching_module_events` | | `/modul-ajar` | Berubah, isi teks tanpa unggahan |
| H. Assessment | `assessments`, `assessment_results`, `assessment_result_events` | | `/asesmen` | Ada |
| I. Teacher Journal | `teaching_journals` | | `/jurnal` | Ada, tanpa lampiran |
| J. Supervision | `academic_supervisions`, `academic_supervision_events` | | `/supervisi` | Berubah, instrumen tetap |
| K. School Document | `school_documents`, `document_versions`, `document_reviews`, `document_categories` | `discard_unuploaded_school_document_draft` | `/dokumen` | Ada |
| L. Parent and Student Monitoring | `habit_records`, `guardian_absence_reports`, `communication_messages`, `class_materials`, `task_submissions`, `task_feedback` | `guardian_attendance`, `habit_students`, `habit_weekly_summary`, `review_guardian_absence_report`, `communication_recipients` | `/ruang-orang-tua`, `/kebiasaan`, `/laporan-ketidakhadiran`, `/komunikasi`, `/materi`, `/tugas` | Ada |
| M. Notification | `notifications`, `announcements` | `count_unread_notifications`, `mark_notification_read` | `/notifikasi`, `/pengumuman` | Ada |
| N. Reporting | View `audit_log` dan tabel tiap modul | `dashboard_overview`, `audit_actor_names` | `/dashboard`, `/audit` | Berubah |
| Tambahan: penghapusan data | `deletion_requests` | `decide_deletion_request`, `execute_deletion_request` | `/penghapusan-data` | Ada |

Notifikasi dibuat trigger database. Klien hanya membaca dan menandai.

# 2.4 Cakupan pengguna API

Lima peran dokumen sumber tetap. Ringkasan haknya di [04-RBAC.md](04-RBAC.md). Akun `pending` dan pengunjung tanpa sesi tidak bisa membaca data sekolah.

# 2.5 Cakupan data

| Data | Status | Keterangan |
| --- | --- | --- |
| Identitas pengguna | Ada | Nama, email, peran |
| Akademik | Ada | |
| Kehadiran dan riwayatnya | Ada | |
| Pembelajaran | Ada | |
| Asesmen | Ada | Rekap tanpa bobot, menunggu skema resmi (D30) |
| Supervisi | Ada | Tiga aspek, menunggu instrumen resmi (D30) |
| Administrasi sekolah | Ada | KSP, RKT, RKAS, SK, administrasi, lainnya |
| Komunikasi | Ada | Pengumuman, notifikasi, pesan guru dan wali |
| Pelaporan | Sebagian | Per modul, lihat [01-PRD.md](01-PRD.md) bagian 5.10 |
| Audit | Ada | |

# 2.6 Cakupan integrasi

| Komponen | Teknologi sekarang | Status |
| --- | --- | --- |
| Frontend | React 19, Vite 6 | Ada |
| Autentikasi | Supabase Auth, TOTP opsional | Ada |
| Database | PostgreSQL di Supabase | Ada |
| REST | PostgREST | Ada |
| Logika bisnis | RPC dan trigger PostgreSQL | Berubah |
| Berkas | Supabase Storage, empat bucket privat | Ada |
| Pertukaran data | XLSX, CSV, PDF di browser | Ada |
| Versi kode | GitHub | Ada |
| Publikasi | Cloudflare Workers | Berubah |

# 2.7 Batasan

Delapan batasan dokumen sumber tetap, dengan dua penegasan:

- WhatsApp Business API **Tidak dikerjakan** (D31 no. 32), bukan sekadar ditunda.
- Endpoint tambahan berarti RPC baru. Syaratnya migration baru, `search_path` tetap, hak jalan dicabut dari `public` dan `anon`, pemeriksaan peran di dalam fungsi, serta tes untuk peran yang berhak dan yang ditolak.

Kunci `service_role` tidak pernah dipakai di browser. Pemakaiannya terbatas pada skrip yang dijalankan pemilik, misalnya `scripts/buat-akun.mjs`.

# 2.8 Hasil yang diharapkan

Tidak berubah. Rancangan perapian lapisan API di sisi klien ada di [ARSITEKTUR_API.md](../ARSITEKTUR_API.md).
