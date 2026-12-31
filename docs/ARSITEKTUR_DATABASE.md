# Arsitektur database SI STIR HEBAT

Model operasional satu sekolah. Direkonsiliasi ulang pada **1 Desember 2026** terhadap katalog produksi `rsvoodhdxyrrprqogwop` (read-only). Baseline lokal memutar **54 migrasi berurutan** dan menghasilkan **57 tabel aplikasi di skema `public`**, semuanya dengan RLS aktif dan primary key. Produksi memuat 53 migrasi pertama; migrasi ke-54 `20261201090000_schema_documentation_and_tidy` menunggu `supabase db push` oleh pemilik.

Dokumen ini memakai nama fisik yang dipanggil aplikasi. Arti setiap tabel, kolom, dan RPC juga tersimpan di database sebagai `COMMENT`, sehingga terlihat di Table Editor Supabase dan di tipe hasil generate. Entitas yang diusulkan blueprint, seperti daftar peran dinamis dan log audit global dalam satu tabel, tetap menjadi usulan.

[Migrasi](../supabase/migrations/) · [Blueprint asal](references/Database_Blueprint_SI_STIR_HEBAT.md) · [Matriks akses](RBAC_MATRIX.md) · [Kontrak API](API_CONTRACT.md)

## Skema

| Skema | Isi | Diekspos Data API |
| --- | --- | --- |
| `public` | 57 tabel aplikasi, view `audit_log` (security invoker), dan RPC untuk klien | Ya, dibatasi grant + RLS |
| `school_private` | Fungsi pembantu RLS (`can_*`, `require_administrator`), trigger guard/audit/notifikasi, `touch_updated_at` | Tidak |
| `drift_archive` | Karantina objek drift dari project hosted lama | Tidak |
| `storage` | Bucket privat `supervision-evidence`, `school-documents`, `class-material-files` | Lewat kebijakan `storage.objects` |

## Dari identitas ke catatan sekolah

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : memiliki
  PROFILES ||--o{ PROFILE_ROLE_CHANGES : riwayat_peran
  PROFILES ||--o| ACCOUNT_IDENTITY_VERIFICATIONS : verifikasi
  PROFILES o|--o| TEACHERS : menautkan
  PROFILES o|--o| STUDENTS : menautkan
  PROFILES ||--o{ PARENT_STUDENT_RELATIONSHIPS : wali
  STUDENTS ||--o{ PARENT_STUDENT_RELATIONSHIPS : anak
  STUDENTS ||--o{ STUDENT_DATA_CHANGE_REQUESTS : mengajukan
  ACADEMIC_YEARS ||--o{ SEMESTERS : dibagi
  ACADEMIC_YEARS ||--o{ SCHOOL_CLASSES : menaungi
  SCHOOL_CLASSES ||--o{ CLASS_ENROLLMENTS : beranggota
  STUDENTS ||--o{ CLASS_ENROLLMENTS : mengikuti
  SCHOOL_CLASSES ||--o{ TEACHER_ASSIGNMENTS : diajar
  TEACHERS ||--o{ TEACHER_ASSIGNMENTS : bertugas
  SUBJECTS ||--o{ TEACHER_ASSIGNMENTS : pelajaran
  TEACHER_ASSIGNMENTS ||--o{ LESSON_SCHEDULES : dijadwalkan
  LESSON_SCHEDULES ||--o{ SCHEDULE_PROPOSALS : diusulkan
  SCHOOL_CLASSES ||--o{ ATTENDANCE_SESSIONS : membuka
  ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : mencatat
  CLASS_ENROLLMENTS ||--o{ ATTENDANCE_RECORDS : peserta
  STUDENTS ||--o{ GUARDIAN_ABSENCE_REPORTS : dilaporkan
  PROFILES ||--o{ TEACHER_ATTENDANCE : hadir
  TEACHER_ATTENDANCE ||--o{ TEACHER_ATTENDANCE_CORRECTIONS : dikoreksi
  TEACHER_ASSIGNMENTS ||--o{ TEACHING_JOURNALS : jurnal
  TEACHER_ASSIGNMENTS ||--o{ TEACHING_MODULES : modul
  TEACHER_ASSIGNMENTS ||--o{ CLASS_MATERIALS : materi_tugas
  CLASS_MATERIALS ||--o{ TASK_SUBMISSIONS : dijawab
  TASK_SUBMISSIONS ||--o| TASK_FEEDBACK : diumpanbalik
  TEACHER_ASSIGNMENTS ||--o{ ASSESSMENTS : menilai
  ASSESSMENTS ||--o{ ASSESSMENT_RESULTS : memiliki
  TEACHERS ||--o{ ACADEMIC_SUPERVISIONS : disupervisi
  DOCUMENT_CATEGORIES ||--o{ SCHOOL_DOCUMENTS : mengelompokkan
  SCHOOL_DOCUMENTS ||--o{ DOCUMENT_VERSIONS : berversi
  SCHOOL_DOCUMENTS ||--o{ DOCUMENT_REVIEWS : ditinjau
  STUDENTS ||--o{ HABIT_RECORDS : harian
  TEACHER_ASSIGNMENTS ||--o{ COMMUNICATION_MESSAGES : percakapan
  PROFILES ||--o{ NOTIFICATIONS : menerima
```

Seseorang di registri boleh belum memiliki akun. Pendaftaran mandiri membuat profil `pending`. Admin mencocokkan identitas (`account_identity_verifications`), lalu menetapkan peran (`assign_school_role`, tercatat di `profile_role_changes`). Setelah itu admin menautkan akun ke registri guru atau siswa, atau membuat pasangan wali–anak. Pencabutan wali menghapus pasangan aktif dan mempertahankan peristiwa penautan. UUID registri tetap menjadi identitas siswa lintas tahun meski nama, kelas, atau akun berubah.

## Peta tabel dan kepemilikan

| Domain | Tabel di public | Aturan penyimpanan |
| --- | --- | --- |
| Identitas dan otorisasi (10) | `profiles`, `profile_role_changes`, `account_identity_verifications`, `teachers`, `students`, `parent_student_relationships`, `account_relationship_events`, `security_audit_events`, `student_data_change_requests`, `student_data_change_events` | Profil memakai PK yang sama dengan Auth. Peran ditetapkan sekali dari `pending` setelah identitas dicocokkan. Pasangan wali–anak memakai PK gabungan. Penautan, pencabutan sesi, dan pengajuan perubahan data tercatat dalam transaksi yang sama. |
| Sekolah dan kalender (12) | `school_settings`, `academic_years`, `semesters`, `subjects`, `school_classes`, `school_calendar_events`, `grading_settings`, `teacher_attendance_status_types`, `teacher_document_types`, `document_categories`, `retention_policies`, `deletion_requests` | `school_settings` dan `grading_settings` adalah tabel satu baris (`id = true`). Kelas dimiliki tahun ajaran. Semester dan rentang kalender diperiksa di DB. Permintaan penghapusan: diajukan, diputus kepala sekolah, dilaksanakan admin. |
| Pengajaran dan jadwal (5) | `class_enrollments`, `teacher_assignments`, `lesson_schedules`, `lesson_schedule_events`, `schedule_proposals` | Indeks unik parsial membatasi satu kelas aktif per siswa per tahun. Jadwal mengikat penugasan, hari ISO, menit sejak 00:00, rentang berlaku, dan revisi. |
| Kehadiran siswa (5) | `attendance_sessions`, `attendance_records`, `attendance_changes`, `attendance_imports`, `guardian_absence_reports` | Satu sesi per kelas dan tanggal. Roster dan identitas siswa disalin saat sesi dibuat. Status `NULL` berarti belum diisi. Persetujuan laporan wali membutuhkan satu kecocokan sesi/peserta. |
| Kehadiran guru (3) | `teacher_attendance`, `teacher_attendance_corrections`, `teacher_attendance_events` | Hari kerja memakai WITA (`Asia/Makassar`) sejak `20261224100000`. ID permintaan menjaga retry check-in/out dan pengajuan koreksi. Koreksi berlaku setelah keputusan kepala sekolah; jam yang tidak diusulkan (`NULL`) tetap memakai jam tercatat. |
| Belajar dan evaluasi (10) | `teaching_journals`, `teaching_modules`, `teaching_module_events`, `class_materials`, `task_submissions`, `task_feedback`, `task_feedback_events`, `assessments`, `assessment_results`, `assessment_result_events` | Materi dan tugas dibedakan oleh `kind`. Asesmen menyimpan peserta dan identitas pelajaran historis. Publikasi menentukan akses keluarga. |
| Supervisi dan dokumen (6) | `academic_supervisions`, `academic_supervision_events`, `school_documents`, `document_versions`, `document_reviews`, `school_document_events` | Metadata versi, review, tahap, dan status ada di PostgreSQL. Objek biner disimpan di bucket privat. Akses berkas bergantung pada baris induk. |
| Pendampingan dan komunikasi (6) | `habit_catalog`, `habit_records`, `habit_events`, `communication_messages`, `announcements`, `notifications` | Pasangan siswa/tanggal unik. `habit_catalog.sort_order` memetakan posisi array `habits`. Notifikasi menyimpan penerima, referensi kejadian, dan `event_key` anti-duplikat. |

## Konvensi kolom

| Kolom | Arti | Ditegakkan oleh |
| --- | --- | --- |
| `id` | UUID (`gen_random_uuid()`); sebagian tabel event memakai `bigint identity`. Tabel satu baris memakai `id boolean = true`, katalog memakai kunci teks (`key`, `code`, `habit_key`, `category`) | PK |
| `created_at` | Waktu dibuat, `timestamptz`; tampilkan dalam WITA (`Asia/Makassar`) | Default `now()` |
| `updated_at` | Waktu perubahan terakhir | Trigger `zz_touch_updated_at` di **setiap** tabel yang punya kolom ini (sejak migrasi ke-54) |
| `revision` | Optimistic concurrency. Klien mengirim revisi awal; revisi basi menghasilkan galat `40001` | Trigger guard / RPC |
| `request_id` | ID idempoten dari klien; kirim ulang tidak membuat baris ganda | Indeks unik |
| `*_name`, `student_code` | Snapshot identitas saat baris dibuat; tidak ikut berubah bila master data diganti | Trigger/RPC pembuat |
| `created_by`, `author_id`, `actor_id`, `updated_by` | Profil pelaku, diisi dari `auth.uid()` di server | Trigger/RPC, bukan klien |
| `is_active` / `active` | Nonaktifkan alih-alih menghapus agar histori tetap utuh | RLS fungsi `can_*` |
| `status` | Nilai alur kerja; daftar sah ada di CHECK constraint dan di `COMMENT` kolom | CHECK |
| Tabel audit `*_events`, `attendance_changes`, `profile_role_changes`, `document_versions`, `document_reviews` | Append-only; `authenticated` tidak punya grant UPDATE/DELETE (diperiksa di produksi 1 Desember). `school_calendar_events` adalah agenda, bukan audit | Grant + trigger audit |

## Batas transaksi dan akses

- **Pembacaan.** Browser memakai kunci publik dan JWT pengguna. Grant tabel/kolom membatasi operasi, RLS membatasi baris, dan fungsi di `school_private` mengevaluasi profil serta relasi. Kontrak lintas beberapa tabel diberikan melalui RPC terpilih seperti `guardian_attendance`, `guardian_overview`, `dashboard_overview`, dan `habit_students`. `principal_queue` dan `teacher_today_summary` berjalan dengan hak pemanggil, dan bagian definer `guardian_overview` ada di `school_private`, jadi ketiganya tidak menambah WARN 0029.
- **Satu kebijakan permissive per tabel/aksi/peran.** Sejak migrasi ke-53 dan ke-54 tidak ada lagi kebijakan permissive ganda (Performance Advisor 0006). Contoh: `students.people_read` menggabungkan admin/kepsek, siswa pemilik, dan guru penugasan aktif; `habit_records.habits_update` menggabungkan pengisi (wali) dan validator (guru), sedangkan pembatasan kolom per peran ada di trigger `habits_guard`.
- **RPC SECURITY DEFINER.** Security Advisor 0029 mencatat 21 RPC di `public` yang dapat dipanggil `authenticated`. Ini disengaja: setiap fungsi memeriksa peran/relasi pemanggil di badan fungsi (mis. `require_administrator()`, cek `role = 'principal'`, `can_review_guardian_absence`), memakai `search_path = ''`, dan `anon` tidak memiliki EXECUTE. Peran yang diizinkan untuk tiap RPC tertulis di `COMMENT ON FUNCTION`. Saat menambah RPC baru, ikuti pola yang sama dan tambahkan tes penolakan di `tests/database.test.mjs`.

**Daftar WARN 0029 per fungsi** (katalog produksi 6 Des 2026; semuanya `search_path=''`, tanpa EXECUTE untuk `anon`):

| Fungsi | Boleh dipanggil oleh | Penjaga di badan fungsi |
| --- | --- | --- |
| `admin_revoke_sessions` | administrator | Cek `profiles.role = administrator` untuk `auth.uid()`; selain itu 42501 |
| `assign_school_role` | administrator | `require_administrator()`; hanya akun `pending` dan peran sekolah yang sah |
| `audit_actor_names` | administrator, kepala sekolah | Cek peran pemanggil (42501); maks. 100 ID; hanya `id` dan nama |
| `cancel_student_data_change` | murid (pemilik pengajuan) | Peran `student` (42501); hanya pengajuan milik `auth.uid()` berstatus `submitted`; revisi dicek |
| `dashboard_overview` | administrator, kepala sekolah | Cek peran pemanggil; peran lain 42501 |
| `decide_deletion_request` | kepala sekolah | Peran `principal` |
| `discard_unuploaded_school_document_draft` | administrator, guru | `can_write_school_document()` (guru wajib terhubung ke data guru aktif); hanya status `draft`; revisi dicek |
| `execute_deletion_request` | administrator | Peran `administrator` (42501); hanya permintaan berstatus `approved` |
| `find_school_account` | administrator | `require_administrator()`; validasi format email; satu hasil |
| `habit_students` | sesuai relasi/penugasan | Baris difilter `school_private.can_read_habits(student_id)` |
| `list_pending_school_accounts` | administrator | `require_administrator()`; maks. 200 baris |
| `mark_notification_read` | setiap akun | Hanya notifikasi milik `auth.uid()` |
| `record_auth_event` | setiap akun | Sesi dan profil wajib ada (42501); hanya `login`, `logout`, `logout_all` untuk `auth.uid()` sendiri; lebih dari 100 kejadian per jam per akun diabaikan (`sessions_revoked` tidak dihitung) |
| `record_teacher_attendance` | guru aktif | Profil `teacher` dengan data guru aktif (42501); mencatat atas nama `auth.uid()`; tanggal WITA |
| `request_teacher_attendance_correction` | guru | Peran `teacher` (42501); diajukan atas nama `auth.uid()`; urutan jam dicek terhadap jam tercatat (22023); hari tanpa catatan wajib mengusulkan jam masuk (P0002), dan catatannya baru dibuat saat disetujui |
| `import_students` | service_role (skrip operator) | Pelaku harus administrator (42501); semua baris diperiksa dulu, lalu disimpan semua atau tidak sama sekali |
| `reset_school_account_verification` | administrator | `require_administrator()`; hanya akun `pending` |
| `review_guardian_absence_report` | guru yang ditugaskan | `school_private.can_review_guardian_absence()` (42501); revisi dicek |
| `review_student_data_change` | administrator | Peran `administrator`; revisi dicek |
| `review_teacher_attendance_correction` | kepala sekolah | Peran `principal`; revisi dicek; menolak wajib beralasan minimal 5 karakter (22023) |
| `submit_student_data_change` | murid aktif | Data murid aktif milik `auth.uid()` wajib ada (42501); kolom dibatasi `name`/`class`/`other` |
| `verify_school_account_identity` | administrator | `require_administrator()`; hanya akun `pending` berstatus email terverifikasi |

- **Koreksi.** Editor kebiasaan mengambil satu pasangan siswa/tanggal. Entri baru memakai INSERT dengan batas unik. Koreksi memakai filter siswa, tanggal, dan revisi awal. Trigger membatasi isi kepada wali dan bidang validasi kepada guru. Perubahan isi membatalkan validasi lama serta mencatat audit dalam transaksi yang sama.
- **Histori dan pelaporan.** FK memelihara referensi, kolom snapshot memelihara identitas historis. Rekap absensi agregat memakai ID siswa dan snapshot terakhir dalam rentang. Perubahan kelompok absensi melalui RPC agar seluruh perubahan dan audit berhasil bersama. Validasi impor mengikat berkas ke satu sesi. View `audit_log` (security invoker) menyatukan jejak audit untuk admin dan kepala sekolah. [Aturan absensi dan asesmen](DECISIONS.md)
- **Indeks.** Semua FK sudah memiliki indeks pendamping (migrasi `20261125090000`). Kunci unik `(student_id, record_date)` melayani editor harian, indeks keanggotaan aktif melayani pemeriksaan roster, dan indeks jadwal guru/kelas melayani pencarian benturan. Advisor "unused index" (INFO) wajar selama produksi belum berisi data; tinjau ulang setelah satu semester pemakaian sebelum menghapus indeks apa pun. [Kajian kapasitas](INFRA_SCALING_CACHE_DB.md)
- **Siklus hidup.** Nonaktifkan registri dan lepaskan tautan akun sesuai prosedur saat siswa keluar. Retensi sementara untuk registri, absensi, nilai, dan jurnal berlangsung selama terdaftar ditambah lima tahun ajaran. Audit lima tahun, komunikasi dan bukti supervisi satu tahun ajaran. [Keputusan](DECISIONS.md) · [Prosedur operator](PROSEDUR_RETENSI_OPERATOR.md)

## Evolusi dan pemulihan

1. Migrasi yang sudah diterapkan bersifat immutable. Tambahkan berkas baru setelah timestamp terakhir. Untuk perubahan kontrak, dahulukan struktur yang dapat melayani frontend sebelumnya, uji pembaca/penulis, lalu alihkan klien.
2. Setiap tabel atau kolom baru wajib diberi `COMMENT`. Tes `schema is fully documented…` di `tests/database.test.mjs` gagal bila ada tabel/kolom `public` tanpa keterangan atau tabel ber-`updated_at` tanpa trigger `zz_touch_updated_at`.
3. Replay skema dari awal dengan `node --test tests/database.test.mjs` pada Node 24. Tes PGlite memakai kontrak Auth dan tabel metadata Storage sintetis. Untuk rilis, jalankan juga skenario HTTP Auth/PostgREST dan unggah/unduh berkas pada stack Supabase.
4. Sebelum promosi, bandingkan timestamp, kolom, kebijakan, grant, dan fungsi terhadap target (`supabase migration list`, Security/Performance Advisor). Cadangan serta uji pemulihan mencakup database dan berkas Storage. Gunakan migrasi koreksi ke depan untuk drift. [Rekonsiliasi per objek](HOSTED_MIGRATION_RECONCILIATION_2026-11-22.md) · [Runbook](RUNBOOK_OPERASIONAL.md)
