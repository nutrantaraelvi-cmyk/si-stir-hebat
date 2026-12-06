-- Merapikan skema dan melengkapi detail (1 Desember 2026).
--
-- 1. Keterangan (COMMENT) untuk schema, ke-57 tabel public, seluruh kolom, dan
--    RPC SECURITY DEFINER. Sebelumnya tidak ada satu pun tabel/kolom yang
--    berketerangan, sehingga Table Editor Supabase dan tipe hasil generate
--    tidak menjelaskan arti status, snapshot, atau kolom audit.
-- 2. Trigger `zz_touch_updated_at` mengisi `updated_at = now()` di setiap UPDATE
--    pada semua tabel yang punya kolom itu. Beberapa tabel (mis.
--    document_categories, grading_settings, retention_policies) diubah langsung
--    lewat PostgREST tanpa trigger/RPC yang memperbarui kolom ini. Nama `zz_`
--    membuatnya berjalan paling akhir di antara trigger BEFORE (urutan abjad),
--    sehingga trigger guard yang ada tetap melihat nilai dari klien.
-- 3. Performance Advisor 0006 (multiple_permissive_policies): gabungkan
--    `habits_update` + `habits_validate` dan `people_read` +
--    `students_assigned_teacher_read`. Kebijakan permissive digabung dengan OR
--    oleh PostgreSQL, jadi akses tidak berubah.
--
-- Tidak ada perubahan data, kolom, atau grant.

-- ---------------------------------------------------------------------------
-- 1. Trigger updated_at otomatis
-- ---------------------------------------------------------------------------

create or replace function school_private.touch_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function school_private.touch_updated_at() from public, anon, authenticated;
comment on function school_private.touch_updated_at() is
  'Trigger BEFORE UPDATE: mengisi updated_at = now(). Dipasang sebagai zz_touch_updated_at di setiap tabel public yang memiliki kolom updated_at.';

do $$
declare
  target regclass;
begin
  for target in
    select c.oid::regclass
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attname = 'updated_at' and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
    order by c.relname
  loop
    execute format('drop trigger if exists zz_touch_updated_at on %s', target);
    execute format(
      'create trigger zz_touch_updated_at before update on %s for each row execute function school_private.touch_updated_at()',
      target
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Gabungkan kebijakan permissive ganda (akses tidak berubah)
-- ---------------------------------------------------------------------------

drop policy if exists habits_update on public.habit_records;
drop policy if exists habits_validate on public.habit_records;

create policy habits_update
  on public.habit_records
  for update
  to authenticated
  using (
    school_private.can_write_habits(student_id)
    or school_private.can_validate_habits(student_id)
  )
  with check (
    school_private.can_write_habits(student_id)
    or school_private.can_validate_habits(student_id)
  );

comment on policy habits_update on public.habit_records is
  'Wali terverifikasi mengubah isi; guru kelas aktif memvalidasi. Pembatasan kolom per peran ditegakkan trigger habits_guard.';

drop policy if exists people_read on public.students;
drop policy if exists students_assigned_teacher_read on public.students;

create policy people_read
  on public.students
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and (
          p.role in ('administrator', 'principal')
          or (p.role = 'student' and students.profile_id = (select auth.uid()))
        )
    )
    or (select school_private.can_read_assigned_student(students.id))
  );

comment on policy people_read on public.students is
  'Admin dan kepala sekolah membaca semua siswa; siswa membaca registri miliknya; guru membaca siswa di kelas penugasannya yang aktif.';

-- ---------------------------------------------------------------------------
-- 3. Keterangan schema
-- ---------------------------------------------------------------------------

comment on schema public is
  'Tabel dan RPC aplikasi SI STIR HEBAT yang diekspos Data API. Semua tabel memakai RLS.';
comment on schema school_private is
  'Fungsi pembantu RLS, trigger guard/audit, dan notifikasi. Tidak diekspos Data API.';
comment on schema drift_archive is
  'Karantina objek drift dari project hosted lama (migration 20261121085900). Tidak diekspos Data API.';

-- ---------------------------------------------------------------------------
-- 4. Keterangan tabel
-- ---------------------------------------------------------------------------

-- Identitas dan otorisasi
comment on table public.profiles is 'Profil aplikasi 1:1 dengan auth.users. Peran pending sampai identitas diverifikasi dan admin menetapkan peran.';
comment on table public.profile_role_changes is 'Riwayat penetapan peran oleh administrator (append-only).';
comment on table public.account_identity_verifications is 'Langkah 1 verifikasi dua langkah: admin mencocokkan identitas pendaftar dengan peran yang diminta sebelum assign_school_role.';
comment on table public.teachers is 'Registri guru/tenaga pendidik. Boleh belum punya akun; profile_id diisi saat akun ditautkan.';
comment on table public.students is 'Registri siswa. UUID menjadi identitas lintas tahun ajaran meski nama, kelas, atau akun berubah.';
comment on table public.parent_student_relationships is 'Pasangan wali–anak terverifikasi (PK gabungan). Menjadi dasar akses orang tua/wali.';
comment on table public.account_relationship_events is 'Jejak penautan dan pelepasan akun ke registri guru, siswa, atau wali (append-only).';
comment on table public.security_audit_events is 'Log keamanan: login, logout, keluar semua perangkat, dan pencabutan sesi oleh admin.';
comment on table public.student_data_change_requests is 'Pengajuan perubahan data oleh siswa; ditinjau admin. Persetujuan nama memperbarui registri.';
comment on table public.student_data_change_events is 'Jejak status pengajuan perubahan data siswa (append-only).';

-- Sekolah dan kalender
comment on table public.school_settings is 'Identitas sekolah (satu baris, id = true): nama, NPSN, alamat, WhatsApp.';
comment on table public.academic_years is 'Tahun ajaran. Paling banyak satu yang aktif.';
comment on table public.semesters is 'Semester 1/2 di dalam tahun ajaran; rentang tanggal harus berada di tahun ajarannya.';
comment on table public.subjects is 'Master mata pelajaran.';
comment on table public.school_classes is 'Rombongan belajar per tahun ajaran.';
comment on table public.school_calendar_events is 'Kalender sekolah: hari besar, libur, kegiatan, dan agenda akademik.';
comment on table public.grading_settings is 'Konfigurasi penilaian (satu baris, id = true), saat ini KKM.';
comment on table public.teacher_attendance_status_types is 'Daftar referensi status kehadiran guru.';
comment on table public.teacher_document_types is 'Daftar referensi jenis dokumen administrasi guru.';
comment on table public.document_categories is 'Kategori dokumen sekolah (KSP, RKT, RKAS, SK, administrasi, lainnya).';
comment on table public.retention_policies is 'Kebijakan retensi per kategori data (keputusan pemilik D12).';
comment on table public.deletion_requests is 'Permintaan penghapusan data: diajukan, diputus kepala sekolah, dilaksanakan admin.';

-- Pengajaran dan jadwal
comment on table public.class_enrollments is 'Keanggotaan siswa di kelas per tahun ajaran. Indeks unik parsial: satu kelas aktif per siswa per tahun.';
comment on table public.teacher_assignments is 'Penugasan guru–kelas–mata pelajaran per tahun ajaran. Dasar akses guru ke data kelas.';
comment on table public.lesson_schedules is 'Jadwal pelajaran mingguan per penugasan, dengan rentang berlaku dan snapshot nama.';
comment on table public.lesson_schedule_events is 'Audit perubahan jadwal pelajaran (append-only).';
comment on table public.schedule_proposals is 'Usulan perubahan jadwal oleh guru, diputus kepala sekolah/admin.';

-- Kehadiran siswa
comment on table public.attendance_sessions is 'Sesi absensi: satu per kelas per tanggal. Roster disalin saat sesi dibuat.';
comment on table public.attendance_records is 'Status kehadiran per siswa per sesi. Status NULL berarti belum diisi.';
comment on table public.attendance_changes is 'Audit perubahan status kehadiran siswa (append-only).';
comment on table public.attendance_imports is 'Jejak impor absensi dari berkas Excel, terikat ke satu sesi.';
comment on table public.guardian_absence_reports is 'Laporan ketidakhadiran dari wali; guru mengonfirmasi atau menolak.';

-- Kehadiran guru
comment on table public.teacher_attendance is 'Check-in/check-out harian guru (hari kerja Asia/Jakarta).';
comment on table public.teacher_attendance_corrections is 'Pengajuan koreksi kehadiran guru, berlaku setelah disetujui kepala sekolah.';
comment on table public.teacher_attendance_events is 'Audit kehadiran guru: check-in/out, pengajuan, dan keputusan koreksi (append-only).';

-- Belajar dan evaluasi
comment on table public.teaching_journals is 'Jurnal mengajar harian (immutable) dengan snapshot nama kelas/mapel/guru/tahun.';
comment on table public.teaching_modules is 'Modul ajar guru dengan alur review kepala sekolah.';
comment on table public.teaching_module_events is 'Audit status modul ajar (append-only).';
comment on table public.class_materials is 'Materi dan tugas kelas (dibedakan oleh kind). Terlihat siswa/wali setelah terbit.';
comment on table public.task_submissions is 'Jawaban tugas dari siswa.';
comment on table public.task_feedback is 'Umpan balik guru atas jawaban tugas; terlihat siswa/wali setelah terbit.';
comment on table public.task_feedback_events is 'Audit umpan balik tugas (append-only).';
comment on table public.assessments is 'Asesmen per penugasan dengan snapshot kelas/mapel. Publikasi membuka akses keluarga.';
comment on table public.assessment_results is 'Nilai per siswa per asesmen dengan snapshot identitas siswa.';
comment on table public.assessment_result_events is 'Audit perubahan nilai (append-only).';

-- Supervisi dan dokumen
comment on table public.academic_supervisions is 'Supervisi akademik empat tahap oleh kepala sekolah; terbit hanya ke guru yang disupervisi.';
comment on table public.academic_supervision_events is 'Audit tahap dan publikasi supervisi (append-only).';
comment on table public.school_documents is 'Dokumen sekolah; berkas di bucket privat school-documents.';
comment on table public.document_versions is 'Versi berkas dokumen sekolah.';
comment on table public.document_reviews is 'Keputusan review dokumen sekolah.';
comment on table public.school_document_events is 'Audit siklus hidup dokumen sekolah (append-only).';

-- Pendampingan dan komunikasi
comment on table public.habit_catalog is 'Katalog tujuh kebiasaan; sort_order memetakan indeks array habit_records.habits.';
comment on table public.habit_records is 'Catatan 7 Kebiasaan harian per siswa (unik per siswa/tanggal). Diisi wali, divalidasi guru.';
comment on table public.habit_events is 'Audit perubahan catatan kebiasaan (append-only).';
comment on table public.communication_messages is 'Pesan guru–wali per penugasan dan siswa (immutable).';
comment on table public.announcements is 'Pengumuman sekolah.';
comment on table public.notifications is 'Notifikasi per penerima. event_key mencegah notifikasi ganda untuk kejadian yang sama.';

-- ---------------------------------------------------------------------------
-- 5. Keterangan kolom khusus domain
-- ---------------------------------------------------------------------------

comment on column public.profiles.id is 'Sama dengan auth.users.id.';
comment on column public.profiles.full_name is 'Nama tampilan dari pendaftaran.';
comment on column public.profiles.role is 'Peran aktif: pending, administrator, principal, teacher, student, parent.';
comment on column public.profiles.requested_role is 'Peran yang diminta saat daftar mandiri (principal, teacher, student, parent).';

comment on column public.profile_role_changes.old_role is 'Peran sebelum diubah.';
comment on column public.profile_role_changes.new_role is 'Peran baru: principal, teacher, student, parent.';
comment on column public.profile_role_changes.changed_at is 'Waktu peran diubah.';

comment on column public.account_identity_verifications.verified_role is 'Peran yang identitasnya sudah dicocokkan admin.';
comment on column public.account_identity_verifications.verified_at is 'Waktu identitas dicocokkan.';

comment on column public.teachers.code is 'Kode/NIP guru, unik.';
comment on column public.teachers.name is 'Nama lengkap guru.';
comment on column public.teachers.profile_id is 'Akun yang ditautkan (NULL bila belum punya akun).';
comment on column public.students.code is 'Kode/NISN siswa, unik.';
comment on column public.students.name is 'Nama lengkap siswa.';
comment on column public.students.profile_id is 'Akun siswa yang ditautkan (NULL bila belum punya akun).';

comment on column public.parent_student_relationships.parent_profile_id is 'Profil orang tua/wali.';
comment on column public.parent_student_relationships.verified_at is 'Waktu admin memverifikasi hubungan wali–anak.';
comment on column public.parent_student_relationships.verified_by is 'Admin yang memverifikasi.';

comment on column public.account_relationship_events.relationship_kind is 'Jenis tautan: teacher, student, parent.';
comment on column public.account_relationship_events.registry_id is 'ID registri guru/siswa yang ditautkan.';
comment on column public.account_relationship_events.profile_id is 'Akun yang ditautkan atau dilepas.';
comment on column public.account_relationship_events.active is 'TRUE saat ditautkan, FALSE saat dilepas.';

comment on column public.security_audit_events.action is 'login, logout, logout_all, sessions_revoked.';
comment on column public.security_audit_events.target_profile_id is 'Profil yang sesinya dicabut (untuk sessions_revoked).';

comment on column public.student_data_change_requests.field is 'Bidang yang diubah: name, class, other.';
comment on column public.student_data_change_requests.current_value is 'Nilai saat pengajuan dibuat.';
comment on column public.student_data_change_requests.requested_value is 'Nilai yang diminta siswa.';
comment on column public.student_data_change_requests.requester_profile_id is 'Akun siswa yang mengajukan.';
comment on column public.student_data_change_requests.status is 'submitted, approved, rejected, cancelled.';
comment on column public.student_data_change_events.action is 'submitted, approved, rejected, cancelled.';
comment on column public.student_data_change_events.request_id is 'Pengajuan terkait.';

comment on column public.school_settings.id is 'Selalu TRUE: tabel satu baris.';
comment on column public.school_settings.name is 'Nama resmi sekolah.';
comment on column public.school_settings.npsn is 'Nomor Pokok Sekolah Nasional (8 digit).';
comment on column public.school_settings.address is 'Alamat sekolah.';
comment on column public.school_settings.whatsapp_number is 'Nomor WhatsApp sekolah untuk tombol kontak (format internasional tanpa +).';

comment on column public.academic_years.name is 'Label tahun ajaran, mis. 2026/2027.';
comment on column public.academic_years.starts_on is 'Tanggal mulai tahun ajaran.';
comment on column public.academic_years.ends_on is 'Tanggal akhir tahun ajaran.';
comment on column public.semesters.number is 'Nomor semester: 1 atau 2.';
comment on column public.semesters.starts_on is 'Tanggal mulai semester.';
comment on column public.semesters.ends_on is 'Tanggal akhir semester.';
comment on column public.subjects.code is 'Kode mata pelajaran, unik.';
comment on column public.subjects.name is 'Nama mata pelajaran.';
comment on column public.school_classes.name is 'Nama rombel, mis. 1A.';
comment on column public.school_classes.grade is 'Tingkat kelas (1–6).';
comment on column public.school_classes.capacity is 'Kapasitas siswa.';

comment on column public.school_calendar_events.event_date is 'Tanggal mulai agenda.';
comment on column public.school_calendar_events.end_date is 'Tanggal akhir agenda (NULL = satu hari).';
comment on column public.school_calendar_events.kind is 'hari_besar, libur, kegiatan, akademik, lainnya.';
comment on column public.school_calendar_events.title is 'Judul agenda.';
comment on column public.school_calendar_events.description is 'Keterangan agenda.';

comment on column public.grading_settings.id is 'Selalu TRUE: tabel satu baris.';
comment on column public.grading_settings.kkm is 'Kriteria Ketuntasan Minimal (0–100).';
comment on column public.teacher_attendance_status_types.code is 'Kode status kehadiran guru.';
comment on column public.teacher_attendance_status_types.label is 'Label tampilan.';
comment on column public.teacher_document_types.name is 'Nama jenis dokumen.';
comment on column public.teacher_document_types.category is 'perencanaan, pembelajaran, penilaian, administrasi, lainnya.';
comment on column public.document_categories.key is 'Kunci kategori: ksp, rkt, rkas, sk, administration, other.';
comment on column public.document_categories.label is 'Label tampilan kategori.';

comment on column public.retention_policies.category is 'registry, attendance, grades, journals, audit, communications, supervision_evidence.';
comment on column public.retention_policies.retention_years is 'Lama retensi (dalam satuan retention_unit).';
comment on column public.retention_policies.retention_unit is 'academic_years atau calendar_years.';
comment on column public.retention_policies.action is 'Tindakan setelah masa retensi: delete, archive, retain.';

comment on column public.deletion_requests.requester_name is 'Nama pihak yang meminta penghapusan.';
comment on column public.deletion_requests.subject_type is 'Subjek data: student, teacher, parent, other.';
comment on column public.deletion_requests.subject_description is 'Uraian data yang diminta dihapus (tanpa data sensitif berlebih).';
comment on column public.deletion_requests.status is 'pending -> approved/rejected (kepala sekolah) -> executed (admin).';
comment on column public.deletion_requests.decision_note is 'Catatan keputusan kepala sekolah.';
comment on column public.deletion_requests.execution_note is 'Catatan pelaksanaan oleh admin.';
comment on column public.deletion_requests.executed_by is 'Admin yang melaksanakan.';
comment on column public.deletion_requests.executed_at is 'Waktu pelaksanaan.';

comment on column public.class_enrollments.is_active is 'Keanggotaan aktif; satu kelas aktif per siswa per tahun ajaran.';

comment on column public.lesson_schedules.weekday is 'Hari ISO: 1 = Senin … 7 = Minggu.';
comment on column public.lesson_schedules.start_minute is 'Menit sejak 00:00 waktu mulai.';
comment on column public.lesson_schedules.end_minute is 'Menit sejak 00:00 waktu selesai (> start_minute).';
comment on column public.lesson_schedules.effective_from is 'Tanggal mulai berlaku.';
comment on column public.lesson_schedules.effective_until is 'Tanggal akhir berlaku (NULL = tanpa batas).';
comment on column public.schedule_proposals.base_revision is 'Revisi jadwal saat usulan dibuat; usulan basi ditolak.';
comment on column public.schedule_proposals.original is 'Snapshot jadwal saat usulan dibuat.';
comment on column public.schedule_proposals.weekday is 'Hari yang diusulkan (1 = Senin).';
comment on column public.schedule_proposals.start_minute is 'Menit mulai yang diusulkan.';
comment on column public.schedule_proposals.end_minute is 'Menit selesai yang diusulkan.';
comment on column public.schedule_proposals.effective_from is 'Tanggal mulai berlaku yang diusulkan.';
comment on column public.schedule_proposals.effective_until is 'Tanggal akhir berlaku yang diusulkan.';
comment on column public.schedule_proposals.status is 'pending, accepted, rejected.';
comment on column public.schedule_proposals.decision_reason is 'Alasan keputusan.';

comment on column public.attendance_sessions.held_on is 'Tanggal absensi (Asia/Jakarta).';
comment on column public.attendance_records.enrollment_id is 'Keanggotaan kelas saat sesi dibuat.';
comment on column public.attendance_records.status is 'present, sick, excused, absent; NULL = belum diisi.';
comment on column public.attendance_changes.record_id is 'Baris kehadiran yang diubah.';
comment on column public.attendance_changes.old_status is 'Status sebelum diubah.';
comment on column public.attendance_changes.new_status is 'Status sesudah diubah.';
comment on column public.attendance_imports.source_name is 'Nama berkas Excel yang diimpor.';
comment on column public.attendance_imports.source_sha256 is 'SHA-256 berkas sumber.';
comment on column public.attendance_imports.changes_sha256 is 'SHA-256 himpunan perubahan yang diterapkan.';
comment on column public.attendance_imports.row_count is 'Jumlah baris di berkas.';
comment on column public.attendance_imports.changed_count is 'Jumlah status yang berubah.';

comment on column public.guardian_absence_reports.report_date is 'Tanggal siswa tidak hadir.';
comment on column public.guardian_absence_reports.reason is 'Alasan dari wali.';
comment on column public.guardian_absence_reports.status is 'submitted, confirmed, rejected.';
comment on column public.guardian_absence_reports.teacher_id is 'Guru (registri) yang meninjau.';
comment on column public.guardian_absence_reports.teacher_note is 'Catatan guru atas laporan.';

comment on column public.teacher_attendance.teacher_profile_id is 'Akun guru.';
comment on column public.teacher_attendance.attendance_on is 'Hari kerja (Asia/Jakarta); unik per guru.';
comment on column public.teacher_attendance.check_in_at is 'Waktu check-in.';
comment on column public.teacher_attendance.check_out_at is 'Waktu check-out.';
comment on column public.teacher_attendance.check_in_request_id is 'ID idempoten check-in dari klien.';
comment on column public.teacher_attendance.check_out_request_id is 'ID idempoten check-out dari klien.';
comment on column public.teacher_attendance_corrections.proposed_check_in_at is 'Check-in yang diusulkan.';
comment on column public.teacher_attendance_corrections.proposed_check_out_at is 'Check-out yang diusulkan.';
comment on column public.teacher_attendance_corrections.status is 'pending, approved, rejected.';
comment on column public.teacher_attendance_events.event_type is 'check_in, check_out, corrected, correction_submitted, correction_approved, correction_rejected.';
comment on column public.teacher_attendance_events.correction_id is 'Pengajuan koreksi terkait (bila ada).';
comment on column public.teacher_attendance_events.old_check_in_at is 'Check-in sebelum perubahan.';
comment on column public.teacher_attendance_events.new_check_in_at is 'Check-in sesudah perubahan.';
comment on column public.teacher_attendance_events.old_check_out_at is 'Check-out sebelum perubahan.';
comment on column public.teacher_attendance_events.new_check_out_at is 'Check-out sesudah perubahan.';

comment on column public.teaching_journals.held_on is 'Tanggal mengajar.';
comment on column public.teaching_journals.topic is 'Topik pembelajaran.';
comment on column public.teaching_journals.activities is 'Kegiatan pembelajaran.';
comment on column public.teaching_journals.reflection is 'Refleksi guru.';
comment on column public.teaching_modules.title is 'Judul modul ajar.';
comment on column public.teaching_modules.objectives is 'Tujuan pembelajaran.';
comment on column public.teaching_modules.activities is 'Langkah kegiatan.';
comment on column public.teaching_modules.status is 'draft, submitted, returned, approved, archived.';
comment on column public.teaching_module_events.status is 'Status modul setelah kejadian.';

comment on column public.class_materials.kind is 'Jenis konten: materi atau tugas.';
comment on column public.class_materials.title is 'Judul materi/tugas.';
comment on column public.class_materials.body is 'Isi materi/instruksi tugas.';
comment on column public.class_materials.status is 'draft, published, archived.';
comment on column public.class_materials.due_on is 'Batas pengumpulan (khusus tugas).';
comment on column public.task_submissions.task_id is 'Tugas (class_materials dengan kind tugas).';
comment on column public.task_submissions.submitted_by is 'Akun yang mengirim (siswa atau wali).';
comment on column public.task_submissions.answer is 'Jawaban teks.';
comment on column public.task_submissions.submitted_at is 'Waktu pengiriman.';
comment on column public.task_feedback.submission_id is 'Jawaban yang diberi umpan balik.';
comment on column public.task_feedback.task_id is 'Tugas terkait.';
comment on column public.task_feedback.feedback is 'Isi umpan balik.';
comment on column public.task_feedback.status is 'draft atau published.';
comment on column public.task_feedback_events.feedback_id is 'Umpan balik terkait.';
comment on column public.task_feedback_events.feedback is 'Isi umpan balik pada revisi ini.';
comment on column public.task_feedback_events.status is 'Status pada revisi ini.';

comment on column public.assessments.title is 'Judul asesmen.';
comment on column public.assessments.assessment_type is 'formative, summative, project, practical, character.';
comment on column public.assessments.held_on is 'Tanggal pelaksanaan.';
comment on column public.assessments.maximum_score is 'Skor maksimum.';
comment on column public.assessments.status is 'draft atau published; published membuka akses siswa/wali.';
comment on column public.assessments.student_count is 'Jumlah peserta (roster disalin saat dibuat).';
comment on column public.assessments.graded_count is 'Jumlah peserta yang sudah dinilai.';
comment on column public.assessment_results.assessment_id is 'Asesmen terkait.';
comment on column public.assessment_results.score is 'Nilai (0 – maximum_score); NULL = belum dinilai.';
comment on column public.assessment_results.feedback is 'Catatan guru untuk siswa.';
comment on column public.assessment_results.change_reason is 'Alasan wajib bila nilai diubah setelah terisi.';
comment on column public.assessment_result_events.result_id is 'Nilai terkait.';
comment on column public.assessment_result_events.old_score is 'Nilai sebelum diubah.';
comment on column public.assessment_result_events.score is 'Nilai sesudah diubah.';
comment on column public.assessment_result_events.feedback is 'Catatan pada revisi ini.';
comment on column public.assessment_result_events.change_reason is 'Alasan perubahan.';

comment on column public.academic_supervisions.scheduled_on is 'Tanggal supervisi.';
comment on column public.academic_supervisions.stage is 'Tahap 1–4: persiapan, observasi, refleksi/umpan balik, tindak lanjut.';
comment on column public.academic_supervisions.focus is 'Fokus supervisi.';
comment on column public.academic_supervisions.preparation is 'Catatan persiapan (wajib mulai tahap 2).';
comment on column public.academic_supervisions.planning_score is 'Skor perencanaan (wajib mulai tahap 3).';
comment on column public.academic_supervisions.instruction_score is 'Skor pelaksanaan pembelajaran.';
comment on column public.academic_supervisions.assessment_score is 'Skor penilaian.';
comment on column public.academic_supervisions.observation_notes is 'Catatan observasi.';
comment on column public.academic_supervisions.reflection is 'Refleksi (wajib tahap 4).';
comment on column public.academic_supervisions.feedback is 'Umpan balik ke guru.';
comment on column public.academic_supervisions.follow_up_plan is 'Rencana tindak lanjut.';
comment on column public.academic_supervisions.target_on is 'Target tanggal tindak lanjut.';
comment on column public.academic_supervisions.follow_up_status is 'planned, in_progress, complete.';
comment on column public.academic_supervisions.follow_up_evaluation is 'Evaluasi tindak lanjut (wajib bila complete).';
comment on column public.academic_supervision_events.stage is 'Tahap setelah kejadian.';
comment on column public.academic_supervision_events.follow_up_status is 'Status tindak lanjut setelah kejadian.';
comment on column public.academic_supervision_events.published is 'TRUE bila supervisi sudah terbit.';

comment on column public.school_documents.owner_profile_id is 'Pemilik/pengunggah dokumen.';
comment on column public.school_documents.category is 'Kategori (document_categories.key).';
comment on column public.school_documents.title is 'Judul dokumen.';
comment on column public.school_documents.description is 'Deskripsi dokumen.';
comment on column public.school_documents.file_path is 'Path objek versi terbaru di bucket school-documents.';
comment on column public.school_documents.mime_type is 'PDF, JPEG, PNG, DOCX, atau XLSX.';
comment on column public.school_documents.file_size is 'Ukuran berkas (byte).';
comment on column public.school_documents.status is 'draft, submitted, approved, needs_revision, archived.';
comment on column public.document_versions.version_number is 'Nomor versi, naik per unggahan.';
comment on column public.document_versions.file_path is 'Path objek di bucket school-documents.';
comment on column public.document_versions.mime_type is 'Jenis berkas.';
comment on column public.document_versions.file_size is 'Ukuran berkas (byte).';
comment on column public.document_versions.uploaded_by is 'Pengunggah versi.';
comment on column public.document_reviews.reviewer_profile_id is 'Peninjau.';
comment on column public.document_reviews.from_status is 'Status sebelum review.';
comment on column public.document_reviews.to_status is 'Status sesudah review.';
comment on column public.document_reviews.note is 'Catatan review.';
comment on column public.school_document_events.event_type is 'created, metadata_updated, version_added, submitted, approved, needs_revision, archived.';
comment on column public.school_document_events.from_status is 'Status sebelum kejadian.';
comment on column public.school_document_events.to_status is 'Status sesudah kejadian.';
comment on column public.school_document_events.version_number is 'Versi terkait (bila ada).';

comment on column public.habit_catalog.habit_key is 'bangun_pagi, beribadah, berolahraga, makan_sehat, gemar_belajar, bermasyarakat, tidur_cepat.';
comment on column public.habit_catalog.label is 'Label tampilan.';
comment on column public.habit_catalog.sort_order is 'Posisi (1-based) di array habit_records.habits.';
comment on column public.habit_records.record_date is 'Tanggal kebiasaan; unik bersama student_id.';
comment on column public.habit_records.habits is 'Tujuh boolean berurutan sesuai habit_catalog.sort_order.';
comment on column public.habit_records.notes is 'Catatan wali.';
comment on column public.habit_records.validation_status is 'pending atau validated; perubahan isi mengembalikan ke pending.';
comment on column public.habit_records.validated_by is 'Guru yang memvalidasi.';
comment on column public.habit_records.validated_at is 'Waktu validasi.';
comment on column public.habit_records.validation_note is 'Catatan validasi guru.';
comment on column public.habit_events.record_id is 'Catatan kebiasaan terkait.';

comment on column public.communication_messages.parent_profile_id is 'Wali yang menjadi pihak percakapan.';
comment on column public.communication_messages.body is 'Isi pesan (immutable).';
comment on column public.communication_messages.author_id is 'Pengirim (guru atau wali).';
comment on column public.announcements.title is 'Judul pengumuman.';
comment on column public.announcements.body is 'Isi pengumuman.';
comment on column public.announcements.status is 'draft, published, archived.';
comment on column public.notifications.recipient_profile_id is 'Penerima notifikasi.';
comment on column public.notifications.category is 'Kelompok tampilan notifikasi.';
comment on column public.notifications.priority is 'normal, important, urgent.';
comment on column public.notifications.title is 'Judul notifikasi.';
comment on column public.notifications.body is 'Ringkasan notifikasi.';
comment on column public.notifications.read_at is 'Waktu dibaca (NULL = belum dibaca); diisi lewat mark_notification_read.';
comment on column public.notifications.reference_type is 'Jenis entitas sumber.';
comment on column public.notifications.reference_id is 'ID entitas sumber.';
comment on column public.notifications.event_key is 'Kunci kejadian unik per penerima untuk mencegah duplikasi.';

-- ---------------------------------------------------------------------------
-- 6. Keterangan kolom umum (hanya mengisi yang masih kosong)
-- ---------------------------------------------------------------------------

do $$
declare
  col record;
  note text;
  fk_target text;
begin
  for col in
    select c.oid as relid, c.relname, a.attnum, a.attname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    where n.nspname = 'public' and c.relkind = 'r'
      and col_description(c.oid, a.attnum) is null
  loop
    note := case col.attname
      when 'id' then 'Kunci utama.'
      when 'created_at' then 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Jakarta).'
      when 'updated_at' then 'Waktu perubahan terakhir; diisi otomatis oleh trigger zz_touch_updated_at.'
      when 'revision' then 'Nomor revisi untuk optimistic concurrency; klien mengirim revisi awal dan mendapat galat 40001 bila basi.'
      when 'created_by' then 'Profil pembuat baris.'
      when 'updated_by' then 'Profil yang terakhir mengubah baris.'
      when 'author_id' then 'Profil penulis.'
      when 'actor_id' then 'Profil pelaku kejadian (auth.uid()).'
      when 'actor_profile_id' then 'Profil pelaku kejadian (auth.uid()).'
      when 'changed_by' then 'Administrator yang mengubah.'
      when 'verified_by' then 'Administrator yang memverifikasi.'
      when 'reviewed_by' then 'Profil peninjau.'
      when 'reviewed_at' then 'Waktu ditinjau.'
      when 'review_note' then 'Catatan peninjau.'
      when 'decided_by' then 'Profil yang memutuskan.'
      when 'decided_at' then 'Waktu diputuskan.'
      when 'published_at' then 'Waktu diterbitkan (NULL = belum terbit).'
      when 'is_active' then 'Penanda aktif; nonaktifkan alih-alih menghapus agar histori tetap utuh.'
      when 'active' then 'Penanda aktif.'
      when 'reason' then 'Alasan yang diisi pengguna.'
      when 'note' then 'Catatan.'
      when 'request_id' then 'ID idempoten dari klien; pengiriman ulang dengan ID sama tidak membuat baris ganda.'
      when 'old_values' then 'Snapshot baris sebelum perubahan (jsonb).'
      when 'new_values' then 'Snapshot baris sesudah perubahan (jsonb).'
      when 'student_code' then 'Snapshot kode/NISN siswa saat baris dibuat.'
      when 'student_name' then 'Snapshot nama siswa saat baris dibuat.'
      when 'teacher_name' then 'Snapshot nama guru saat baris dibuat.'
      when 'class_name' then 'Snapshot nama kelas saat baris dibuat.'
      when 'subject_name' then 'Snapshot nama mata pelajaran saat baris dibuat.'
      when 'academic_year_name' then 'Snapshot nama tahun ajaran saat baris dibuat.'
      when 'status' then 'Status alur kerja; nilai sah dibatasi CHECK constraint.'
      when 'label' then 'Label tampilan.'
      else null
    end;

    if note is null then
      select format('Referensi ke %s.', con.confrelid::regclass)
        into fk_target
        from pg_constraint con
        where con.conrelid = col.relid and con.contype = 'f' and con.conkey[1] = col.attnum
        limit 1;
      note := fk_target;
    end if;

    if note is not null then
      execute format('comment on column public.%I.%I is %L', col.relname, col.attname, note);
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Keterangan RPC SECURITY DEFINER yang memang diekspos (Security Advisor 0029)
--    Setiap fungsi memeriksa peran/relasi pemanggil di dalam badan fungsi;
--    anon tidak memiliki EXECUTE.
-- ---------------------------------------------------------------------------

comment on function public.admin_revoke_sessions(uuid) is 'Admin saja: mencabut semua sesi pengguna target dan mencatat security_audit_events.';
comment on function public.assign_school_role(uuid, text) is 'Admin saja: menetapkan peran setelah identitas diverifikasi (account_identity_verifications).';
comment on function public.audit_actor_names(uuid[]) is 'Admin/kepala sekolah: memetakan ID pelaku ke nama untuk tampilan audit.';
comment on function public.cancel_student_data_change(uuid, integer) is 'Siswa pemilik: membatalkan pengajuan perubahan data yang masih submitted.';
comment on function public.dashboard_overview() is 'Ringkasan dashboard sesuai peran pemanggil.';
comment on function public.decide_deletion_request(uuid, boolean, text) is 'Kepala sekolah saja: menyetujui/menolak permintaan penghapusan.';
comment on function public.discard_unuploaded_school_document_draft(uuid, integer) is 'Pemilik: membuang draf dokumen yang berkasnya gagal diunggah.';
comment on function public.execute_deletion_request(uuid, text) is 'Admin saja: mencatat pelaksanaan permintaan yang sudah disetujui.';
comment on function public.habit_students() is 'Daftar siswa yang boleh diisi/divalidasi kebiasaannya oleh pemanggil.';
comment on function public.list_pending_school_accounts() is 'Admin saja: daftar akun pending beserta email untuk verifikasi.';
comment on function public.mark_notification_read(uuid) is 'Penerima saja: menandai notifikasi miliknya sudah dibaca.';
comment on function public.record_auth_event(text) is 'Pengguna masuk: mencatat login/logout/logout_all miliknya sendiri.';
comment on function public.record_teacher_attendance(text, uuid) is 'Guru: check-in/check-out idempoten untuk hari ini (Asia/Jakarta).';
comment on function public.request_teacher_attendance_correction(uuid, date, timestamptz, timestamptz, text) is 'Guru: mengajukan koreksi kehadiran miliknya.';
comment on function public.reset_school_account_verification(uuid) is 'Admin saja: membatalkan verifikasi identitas akun pending.';
comment on function public.review_guardian_absence_report(uuid, integer, text, text) is 'Guru yang ditugaskan di kelas siswa: mengonfirmasi/menolak laporan wali dan menyesuaikan absensi.';
comment on function public.review_student_data_change(uuid, integer, text, text) is 'Admin saja: meninjau pengajuan perubahan data siswa.';
comment on function public.review_teacher_attendance_correction(uuid, integer, text, text) is 'Kepala sekolah saja: memutus koreksi kehadiran guru.';
comment on function public.submit_student_data_change(text, text, text) is 'Siswa: mengajukan perubahan data registri miliknya.';
comment on function public.verify_school_account_identity(uuid, text) is 'Admin saja: langkah 1 verifikasi dua langkah (cocokkan identitas).';
