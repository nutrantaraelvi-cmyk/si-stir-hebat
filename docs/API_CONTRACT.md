# Kontrak API backend untuk UI

Dokumen ini adalah kontrak TypeScript antara backend Codex dan UI Qoder. Sumber implementasi tetap modul di `src/features/*/api` dan `src/lib`. Hanya panggil fungsi API dari klien Supabase terkonfigurasi; PostgreSQL RLS, grant minimum, validasi server, dan Storage policy adalah otoritas akses. Jangan menganggap kontrol UI sebagai izin.

Semua daftar memakai halaman 0-based, maksimum 25 baris, dan mengembalikan satu baris sentinel melalui `hasMore` untuk memberi sinyal **"Daftar terpotong; muat halaman berikutnya."** Peran yang dijelaskan di bawah adalah cakupan data yang ditegakkan backend, bukan filter UI.

```ts
import type { SupabaseClient } from '@supabase/supabase-js'
type Page<T> = { items: T[]; hasMore: boolean }
```

## Konfigurasi dan mode demo

```ts
// src/lib/config.ts
export type PublicSupabaseConfig = { url: string; key: string }
export const publicSupabaseConfig: PublicSupabaseConfig | null
export const isConfigured: boolean
export const demoAllowed: boolean // import.meta.env.DEV === true && !isConfigured
```

`getPublicSupabaseConfig(url, publishableKey)` dan `resolvePublicRuntimeConfig(url, publishableKey, dev)` adalah helper validasi/test. Aplikasi memakai `isConfigured` dan `demoAllowed` yang diekspor di atas sebagai satu sumber kebenaran. Hanya `VITE_SUPABASE_URL` dan publishable key `VITE_SUPABASE_PUBLISHABLE_KEY` yang boleh tersedia pada klien; secret/service-role tidak pernah menjadi konfigurasi UI.

## Pencarian akun untuk penautan

Halaman `/tautan-akun` memakai [`cariAkunSekolah`](../src/features/school/accounts-api.ts), yang memanggil `find_school_account(lookup_email)`. Backend memeriksa peran administrator dan mencari alamat email terverifikasi yang cocok persis setelah normalisasi. Hasilnya maksimal satu akun dengan `profile_id`, `full_name`, `email`, dan `role`. Klien mengembalikan `null` jika akun tidak ditemukan.

RPC `set_account_relationship` menegakkan kecocokan peran saat menyimpan relasi. Kontrol pencarian dan penyimpanan tercakup pada [tes database](../tests/database.test.mjs) dan implementasi pencarian didefinisikan di [migrasi pencarian akun](../supabase/migrations/20261201100000_admin_account_lookup.sql).

## Komunikasi guru–wali

```ts
// src/features/komunikasi/api
type PesanKomunikasi = {
  id: string; assignment_id: string; student_id: string; parent_profile_id: string
  body: string; author_id: string; created_at: string
}
type PesanBaru = Pick<PesanKomunikasi,
  'id' | 'assignment_id' | 'student_id' | 'parent_profile_id' | 'body'>
type PenerimaKomunikasi = {
  assignment_id: string; student_id: string; parent_profile_id: string
  teacher_name: string; student_name: string; parent_name: string
}
function daftarPesan(client: SupabaseClient, page?: number): Promise<Page<PesanKomunikasi>>
function cariPesan(client: SupabaseClient, id: string): Promise<PesanKomunikasi | null>
function kirimPesan(client: SupabaseClient, pesan: PesanBaru): Promise<PesanKomunikasi>
function daftarPenerima(client: SupabaseClient, page?: number): Promise<Page<PenerimaKomunikasi>>
function semuaPenerima(client: SupabaseClient): Promise<{ items: PenerimaKomunikasi[]; truncated: boolean }>
```

Guru dan wali hanya memperoleh percakapan dalam relasi penugasan/anak yang terverifikasi. `id` dibuat klien dan dipertahankan saat retry agar respons yang hilang tidak menggandakan pesan. Isi pesan adalah data komunikasi pribadi; jangan salin ke notifikasi.

RPC `communication_recipients` mengembalikan satu baris per guru, kelas, murid, dan wali, bukan per mapel. `assignment_id` adalah penugasan aktif tertua guru itu di kelas tersebut dan dipakai untuk pesan baru; `assignment_ids` memuat semua penugasan aktifnya, supaya nama pada riwayat tetap ditemukan untuk pesan yang memakai mapel lain (`indeksPenerima`). Pilihan penerima memakai `semuaPenerima`, yang membaca semua halaman (paling banyak 40), karena wali yang tidak tampil tidak bisa dihubungi; `truncated` bernilai `true` bila batas itu tercapai.

## Dokumen sekolah

```ts
// src/features/school-documents/api
type DocumentCategory = 'ksp' | 'rkt' | 'rkas' | 'sk' | 'administration' | 'other'
type SchoolDocumentStatus = 'draft' | 'submitted' | 'approved' | 'needs_revision' | 'archived'
type SchoolDocument = {
  id: string; owner_profile_id: string; category: DocumentCategory; title: string
  description: string; file_path: string; mime_type: string; file_size: number
  status: SchoolDocumentStatus; review_note: string; revision: number
  created_at: string; updated_at: string
}
type SchoolDocumentVersion = {
  id: string; document_id: string; version_number: number; file_path: string
  mime_type: string; file_size: number; uploaded_by: string; created_at: string
}
type SchoolDocumentReview = {
  id: string; document_id: string; reviewer_profile_id: string
  from_status: SchoolDocumentStatus; to_status: SchoolDocumentStatus
  note: string; created_at: string
}
type SchoolDocumentCategory = { key: DocumentCategory; label: string; is_active: boolean }
function daftarDokumenSekolah(client: SupabaseClient, page?: number, status?: SchoolDocumentStatus): Promise<Page<SchoolDocument>>
function daftarKategoriDokumen(client: SupabaseClient): Promise<SchoolDocumentCategory[]>
function buatDrafDokumenSekolah(client: SupabaseClient, input: {
  category: DocumentCategory; title: string; description?: string; file: File
}): Promise<SchoolDocument>
function tambahVersiDokumenSekolah(client: SupabaseClient, documentId: string,
  expectedRevision: number, file: File): Promise<SchoolDocument>
function riwayatVersiDokumen(client: SupabaseClient, documentId: string): Promise<SchoolDocumentVersion[]>
function riwayatTinjauanDokumen(client: SupabaseClient, documentId: string): Promise<SchoolDocumentReview[]>
function tindakLanjutDokumen(client: SupabaseClient, documentId: string, revision: number,
  status: 'submitted' | 'approved' | 'needs_revision' | 'archived', reviewNote?: string): Promise<SchoolDocument>
```

Bucket `school-documents` harus privat. API menolak selain PDF/JPEG/PNG/DOCX/XLSX dan ukuran di atas 10 MiB; server-side Storage limit dan MIME policy tetap wajib. Kepala sekolah meninjau/mengesahkan dokumen; administrator hanya menangani kelola teknis tanpa hak persetujuan; guru mengelola dokumen miliknya pada status yang diizinkan. Siswa/wali tidak punya akses. Perubahan status memakai `revision` optimistik dan membuat riwayat review; otorisasi mutasi tetap di RLS/RPC. Klien hanya memfilter dengan `revision`, tidak pernah mengirimnya: kolom itu dinaikkan trigger dan menulisnya ditolak `42501`. Berkas hanya dapat diganti selama dokumen draf atau perlu revisi, untuk peran mana pun; administrator tidak dapat mengubah catatan tinjauan. Berkas yang sudah tercatat sebagai versi tidak dapat dihapus, ditimpa, atau dipindah lewat Storage. `createSignedUploadUrl` ditolak di semua bucket; pakai `upload` biasa. Mengajukan dokumen yang berkasnya belum terunggah ditolak `55000`. `discard_unuploaded_school_document_draft` hanya menerima status `draft`. `pesanGalatDokumen(error)` memberi kalimat untuk penolakan database yang pasti (berkas belum terunggah, akun belum terhubung ke data guru aktif) dan untuk galat yang dilempar API ini sendiri, serta `undefined` untuk galat lain.

## Notifikasi

```ts
// src/features/notifications/api
type Notification = {
  id: string; recipient_profile_id: string
  category: 'announcement' | 'absence_report' | 'supervision' | 'assessment' |
    'document' | 'teaching_module' | 'communication' | 'system'
  priority: 'normal' | 'important' | 'urgent'; title: string; body: string
  read_at: string | null; created_at: string
  reference_type: 'announcement' | 'absence_report' | 'supervision' | 'document' |
    'teaching_module' | 'communication' | 'assessment' | null
  reference_id: string | null; event_key: string
}
function daftarNotifikasi(client: SupabaseClient, page?: number): Promise<Page<Notification>>
function tandaiNotifikasiDibaca(client: SupabaseClient, id: string): Promise<Notification>
function validateNotificationPage(page: number): void
// RPC public.count_unread_notifications() (SECURITY INVOKER, RLS berlaku): jumlah belum dibaca milik auth.uid()
function hitungNotifikasiBelumDibaca(client: SupabaseClient): Promise<number>
// Tautan tujuan; reference_id asesmen harus UUID. Tujuan memeriksa izin terkini saat dibuka.
function tautanNotifikasi(item): { to: string; label: string } | null // assessment -> /asesmen?asesmen=<id> "Lihat asesmen"
```

**Peserta tidak ikut** (migration `20261230090100`): `assessment_results.not_participating` boleh `true` hanya bila `score` kosong. Publikasi mensyaratkan setiap peserta punya nilai atau ditandai tidak ikut; `graded_count` menghitung keduanya.

**Susulan** (migration `20261230090200`): `attendance_sessions` dan `teaching_journals` menerima `held_on` dari 3 hari lalu sampai hari ini (WITA). Tanggal lampau wajib menyertakan `late_reason` 5-300 karakter; selain itu ditolak `23514`. Untuk hari ini alasan diabaikan.

**Asesmen terbit** (migration `20261129090000`): transisi `draft -> published` tetap lewat `UPDATE assessments set status='published'` dengan kunci `revision`. Trigger `assessment_published_notification` (AFTER UPDATE OF status, satu transaksi dengan publikasi) memberi tahu `distinct` penerima dari snapshot `assessment_results` x `student_audience` saat terbit: murid aktif berakun `student` dan wali terverifikasi berperan `parent`. Akun pending, siswa nonaktif, relasi yang dicabut, murid di luar snapshot, dan guru penulis tidak diberi tahu. `event_key = assessment:<id>:published`; constraint unik `(recipient_profile_id, event_key)` + `ON CONFLICT DO NOTHING` menjamin paling banyak satu notifikasi per penerima. Simpan draf, publikasi gagal, dan koreksi nilai setelah terbit tidak membuat notifikasi. Judul/isi umum: "Hasil asesmen diterbitkan".

**Nilai dikoreksi** (migration `20261231100500`): bila `score` atau `not_participating` berubah pada asesmen yang sudah terbit, murid dan walinya menerima notifikasi kategori `assessment` dengan referensi asesmen itu. Setiap koreksi satu notifikasi per penerima. Perubahan umpan balik saja tidak mengirim apa pun.

Penerima hanya membaca notifikasinya sendiri. Notifikasi bersifat in-app dan tidak boleh berisi nama lengkap, nilai, alasan absen, isi komunikasi, atau konten sensitif lain; gunakan kategori, pesan umum, dan tautan ke halaman berotorisasi. Trigger sumber: pengumuman terbit, perubahan status dokumen/modul ajar/supervisi, laporan absen wali, pesan baru, materi/tugas, umpan balik tugas, koreksi absensi guru, usulan jadwal, akun, dan asesmen terbit.

## Pengajuan perubahan data murid

Migration `20261129120000_student_data_change_requests.sql` (diterapkan ke produksi 29 November 2026). Halaman `/perubahan-data`.

```ts
// src/features/data-changes/api
type DataChangeField = 'name' | 'class' | 'other'
type DataChangeStatus = 'submitted' | 'approved' | 'rejected' | 'cancelled'
type DataChangeRequest = {
  id: string; student_id: string; field: DataChangeField
  current_value: string; requested_value: string; reason: string
  status: DataChangeStatus; review_note: string; reviewed_at: string | null
  revision: number; created_at: string; student?: { name: string; code: string } | null
}
function daftarPengajuanData(client, { withStudent?, openOnly?, page? }, signal?): Promise<Page<DataChangeRequest>>
function ajukanPerubahanData(client, field, requested, reason): Promise<DataChangeRequest>   // rpc submit_student_data_change
function batalkanPerubahanData(client, { id, revision }): Promise<DataChangeRequest>          // rpc cancel_student_data_change
function tinjauPerubahanData(client, { id, revision }, 'approved' | 'rejected', note)          // rpc review_student_data_change
```

- `submit_student_data_change(target_field, requested, reason)`: hanya akun `student` yang tertaut ke registri murid aktif. Nilai 1–300 karakter (nama 1–120 dan harus berbeda dari nama sekarang), alasan 5–500. `current_value` diisi server (nama registri atau kelas aktif). Satu pengajuan `submitted` per murid per jenis data (`23505`).
- `cancel_student_data_change(target_id, expected_revision)`: murid pengaju, selama `submitted`.
- `review_student_data_change(target_id, expected_revision, decision, note)`: hanya administrator. Penolakan wajib bercatatan 5–500. Persetujuan `name` memperbarui `students.name` dalam transaksi yang sama (`55000` bila registri nonaktif). Kelas/data lain diubah manual di Data Sekolah.
- Kode galat: `42501` peran salah, `22023` isian tidak valid, `40001` revisi berubah atau sudah ditinjau.
- Baca (RLS): administrator semua; murid miliknya sendiri. Kepala sekolah, guru, wali, dan pending tidak membaca. Tidak ada grant insert/update/delete ke klien.
- Notifikasi kategori `account`, `reference_type = 'student_data_change'`: pengajuan -> semua administrator; keputusan -> murid. Isi umum tanpa nama/nilai. Tautan klien: `/perubahan-data`.
- Audit: `student_data_change_events` (baca admin/kepsek) masuk `audit_log` dengan modul `perubahan_data`.

## Laporan ketidakhadiran wali

```ts
// src/features/parents/api/absence-reports
type GuardianAbsenceReport = {
  id: string; request_id: string; student_id: string; parent_profile_id: string
  report_date: string; reason: string
  status: 'submitted' | 'confirmed' | 'rejected'
  teacher_id: string | null; teacher_note: string; revision: number
  created_at: string; updated_at: string
}
function daftarLaporanKetidakhadiran(client: SupabaseClient, studentId?: string,
  page?: number): Promise<Page<GuardianAbsenceReport>>
function validateAbsenceReport(reportDate: string, reason: string, today: string): string
function kirimLaporanKetidakhadiran(client: SupabaseClient,
  report: Pick<GuardianAbsenceReport, 'request_id' | 'student_id' | 'report_date' | 'reason'>,
  today: string): Promise<GuardianAbsenceReport>
function reviewLaporanKetidakhadiran(client: SupabaseClient, id: string, revision: number,
  decision: 'confirmed' | 'rejected', note: string): Promise<GuardianAbsenceReport>
```

Wali hanya mengirim untuk anak tertaut; guru kelas meninjau laporan kelasnya. Mengirim laporan tidak mengisi absensi. Hanya keputusan `confirmed` guru yang mengisi status tidak hadir melalui RPC dengan jejak revisi dan audit; keputusan `rejected` menutup laporan tanpa mengubah absensi. Konfirmasi ditolak `55000` bila tidak ada tepat satu catatan absensi pada tanggal itu; jumlah mapel yang diampu guru di kelas tersebut tidak berpengaruh. Request ID wajib stabil saat retry.

## Absensi guru

```ts
// src/features/attendance/api/teacher-attendance
type TeacherAttendance = {
  id: string; teacher_profile_id: string; attendance_on: string
  check_in_at: string | null; check_out_at: string | null
  check_in_request_id: string; check_out_request_id: string | null
  revision: number; created_at: string; updated_at: string
}
type TeacherAttendanceCorrection = {
  id: string; request_id: string
  attendance_id: string | null // null selama hari itu belum punya catatan
  attendance_on: string; requester_profile_id: string
  proposed_check_in_at: string | null; proposed_check_out_at: string | null; reason: string
  status: 'pending' | 'approved' | 'rejected'; reviewed_by: string | null
  reviewed_at: string | null; review_note: string; revision: number; created_at: string
  // hanya pada hasil daftar, tidak pada hasil RPC
  teacher_attendance?: Pick<TeacherAttendance, 'check_in_at' | 'check_out_at'> | null
}
function daftarAbsensiGuru(client: SupabaseClient, from: string, through: string,
  page?: number): Promise<Page<TeacherAttendance>>
function catatAbsensiGuru(client: SupabaseClient, action: 'check_in' | 'check_out',
  requestId: string): Promise<TeacherAttendance>
function ajukanKoreksiAbsensiGuru(client: SupabaseClient, input: {
  request_id: string; attendance_on: string; proposed_check_in_at: string | null
  proposed_check_out_at: string | null; reason: string
}): Promise<TeacherAttendanceCorrection>
function tinjauKoreksiAbsensiGuru(client: SupabaseClient, id: string, revision: number,
  decision: 'approved' | 'rejected', note?: string): Promise<TeacherAttendanceCorrection>
function daftarKoreksiAbsensiGuru(client: SupabaseClient,
  status?: TeacherAttendanceCorrection['status'], page?: number): Promise<Page<TeacherAttendanceCorrection>>
function namaGuruAbsensi(client: SupabaseClient, profileIds: readonly string[]): Promise<Record<string, string>>
```

Check-in/out menggunakan `requestId` idempoten. Guru aktif mengajukan koreksi dengan `request_id` stabil untuk retry; hanya kepala sekolah yang menyetujui/menolak. Administrator tidak menyetujui koreksi. Siswa, wali, pending, dan anonim tidak dapat mencatat atau meninjau. Semua batas peran, tanggal, dan transisi status ditegakkan RPC/RLS. Tanggal operasional mengikuti WITA (`Asia/Makassar`). Menolak koreksi wajib beralasan minimal 5 karakter (`22023`); menyetujui tidak.

Koreksi boleh mengusulkan jam masuk saja, jam keluar saja, atau keduanya; `null` berarti jam tercatat tidak diubah. RPC menolak `22023` bila tanggal usulan berbeda dari `attendance_on` atau bila hasil akhirnya membuat jam keluar lebih awal dari jam masuk. Hari tanpa catatan juga boleh dikoreksi, asalkan jam masuk diusulkan (`P0002` bila tidak); catatannya baru dibuat saat kepala sekolah menyetujui (migration `20261230090000`). `namaGuruAbsensi` dipakai kepala sekolah dan administrator agar catatan dan koreksi tampil dengan nama guru.

## 7 Kebiasaan

```ts
// src/features/student-habits/api
const habitLabels: readonly [
  'Bangun pagi', 'Beribadah', 'Berolahraga', 'Makan sehat',
  'Gemar belajar', 'Bermasyarakat', 'Tidur cepat'
]
type HabitRecord = {
  id: string; student_id: string; record_date: string; habits: boolean[]; notes: string
  validation_status: 'pending' | 'validated'; validated_by: string | null
  validated_at: string | null; validation_note: string; revision: number; updated_at: string
}
type HabitDraft = Pick<HabitRecord, 'student_id' | 'record_date' | 'habits' | 'notes'>
type HabitWeeklySummary = {
  student_id: string; student_name: string; days_expected: number
  days_filled: number; days_missing: number; bangun_pagi: number; beribadah: number
  berolahraga: number; makan_sehat: number; gemar_belajar: number
  bermasyarakat: number; tidur_cepat: number
}
function daftarKebiasaan(client: SupabaseClient, studentId?: string, page?: number): Promise<Page<HabitRecord>>
function validateHabitDraft(draft: Pick<HabitDraft, 'record_date' | 'habits' | 'notes'>,
  today: string): string
function ambilKebiasaanHarian(client: SupabaseClient, studentId: string, date: string): Promise<HabitRecord | null>
function simpanKebiasaan(client: SupabaseClient, draft: HabitDraft, today: string,
  expectedRevision?: number | null): Promise<HabitRecord>
function validasiKebiasaan(client: SupabaseClient, id: string, revision: number, note: string): Promise<HabitRecord>
function ringkasanKebiasaanMingguan(client: SupabaseClient, weekStart: string,
  studentId?: string, page?: number): Promise<Page<HabitWeeklySummary>>
```

Wali mencatat untuk anak yang tertaut. Guru hanya memantau rekap kelas yang ditugaskan; siswa membaca catatan diri sesuai kebijakan publikasi; kepala sekolah/admin mengikuti cakupan kebijakan. Katalog tetap tujuh item. Tidak ada peringkat. Catatan yang tidak ada/sel kosong berarti **belum diisi**, bukan nilai `false`/"tidak dilakukan"; `days_missing` adalah hitungan hari tanpa catatan.

Editor membaca satu pasangan siswa/tanggal saat memuat formulir. Revisi kosong membuat entri baru. Untuk koreksi, kirim revisi yang ditampilkan saat formulir dibuka. Data API menerapkan pembaruan pada siswa, tanggal dan revisi yang cocok. Konflik insert atau perubahan revisi memerlukan muat ulang. Perubahan isi oleh wali membatalkan validasi lama, sehingga guru dapat meninjau catatan terkini.

## Ringkasan dashboard

```ts
// src/lib/dashboard-overview
type DashboardOverview = {
  profile: { full_name: string; role: 'administrator' | 'principal' }
  active: { students: number; teachers: number; classes: number }
  supervision_stages: Record<'1' | '2' | '3' | '4', number>
  teaching_modules: { submitted: number; returned: number }
  announcements: {
    published_count: number; draft_count: number
    recent: { id: string; title: string; body: string; status: 'published'; created_at: string }[]
  }
}
function getDashboardOverview(client: SupabaseClient): Promise<DashboardOverview>
```

`getDashboardOverview` memanggil RPC tunggal `dashboard_overview()` untuk administrator/kepala sekolah. Peran lain/pending tidak memanggil RPC ini. RLS dan RPC membatasi hasil; UI hanya merender ringkasan yang diterima.

## Ringkasan per peran

Tiga RPC baca, tanpa parameter. Belum ada halaman yang memanggilnya. Migration `20261231100200` sampai `20261231100400`, belum diterapkan di produksi.

```ts
type Antrean = { pending: number; oldest_at: string | null }
// principal_queue(): hanya kepala sekolah, peran lain 42501
type PrincipalQueue = {
  queue: { teaching_modules: Antrean; school_documents: Antrean; teacher_attendance_corrections: Antrean; deletion_requests: Antrean }
  supervision: { stages: Record<'1' | '2' | '3' | '4', number>; follow_up_overdue: number } // hanya yang belum terbit
}
// teacher_today_summary(): hanya guru dengan data guru aktif, selain itu 42501
type TeacherTodaySummary = {
  day: string; is_holiday: boolean; lessons_today: number
  attendance: { classes_today: number; unopened: number }; journals_missing: number
  absence_reports_submitted: number; submissions_without_feedback: number
  teaching_modules_returned: number; school_documents_needs_revision: number; habits_pending: number
}
// guardian_overview(): satu baris per anak aktif yang tertaut; peran lain menerima []
type GuardianOverview = {
  id: string; name: string; class_name: string | null
  attendance_today: { status: string | null; updated_at: string | null } | null // null: sesi belum dibuka
  tasks_due: { count: number; nearest_due_on: string | null } // hari ini sampai 3 hari ke depan
  pending_reports: number // laporan milik wali itu sendiri
  habit_today: 'pending' | 'validated' | null // null: belum diisi
}[]
```

"Hari ini" memakai WITA. Pada hari libur sekolah `lessons_today`, `attendance`, dan `journals_missing` bernilai 0 dan `is_holiday` bernilai `true`. Bedakan `lessons_today: 0` (tidak ada jadwal) dari `unopened: 0` (semua sesi sudah dibuka).

## Status kontrak

- Tipe dan nama fungsi pada komunikasi, dokumen, notifikasi, laporan ketidakhadiran, absensi guru, kebiasaan, dashboard, serta konfigurasi dicocokkan dengan implementasi API lokal pada branch `ai/codex-foundation`.
- Kontrak ini adalah antarmuka lintas agen untuk Qoder. Keberadaan tabel/RPC dan hasil tes lokal tidak membuktikan schema diterapkan ke hosted.
- Riwayat hosted terakhir yang diverifikasi mencatat 23 migration sampai `20261113074045`; migration fitur berikutnya belum diterapkan. Advisor hosted masih memiliki temuan `auth_leaked_password_protection`.
- Perbarui tipe dan fungsi saat backend berubah. Sebelum integrasi UI, jalankan `npm run check` dan pastikan mock browser mengikuti nama fungsi, parameter, status, serta sinyal `hasMore`.

