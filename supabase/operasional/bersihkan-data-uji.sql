-- Membersihkan data UAT dari produksi sebelum data guru dan murid diisi.
-- Dipakai pada docs/GO_LIVE_2027-01.md langkah 11. Bukan migration: jangan
-- dipindahkan ke supabase/migrations.
--
-- Yang dihapus : semua akun selain yang disebut; semua guru, murid, dan kegiatan;
--                serta tahun ajaran, mata pelajaran, dan kelas berlabel "Data
--                Contoh" (termasuk semester dan kelas di tahun ajaran berlabel).
-- Yang bertahan: akun yang disebut beserta riwayat peran dan auditnya; identitas
--                sekolah dan data dasar tanpa label, yang asli sejak 30 Desember
--                2026; serta data bawaan migration.
-- Tidak disentuh: berkas di Storage. Hapus lewat dashboard Supabase.
--
-- Cara pakai, dalam satu sesi database yang sama:
--   1. Periksa dulu. Skrip SELALU berhenti dengan galat berisi laporan, dan
--      tidak ada yang terhapus:
--        select set_config('uji.akun_tetap', 'email-admin, email-kepsek', false);
--        <isi berkas ini>
--   2. Setelah pemilik menyetujui daftar akunnya dan cadangan terbaru LULUS uji
--      pulih, jalankan lagi dengan jumlah akun yang disetujui:
--        select set_config('uji.akun_tetap', 'email-admin, email-kepsek', false),
--               set_config('uji.mode', 'hapus', false),
--               set_config('uji.setuju_hapus_akun', 'JUMLAH', false);
--        <isi berkas ini>
--
-- Skrip menolak bila ada administrator yang tidak disebut, bila ada akun, guru,
-- atau murid tanpa label "Data Contoh", bila ada tabel yang belum dikenal, atau
-- bila UAT masih menyisakan perubahan pada identitas, tahun ajaran, atau semester asli.
-- Mata pelajaran dan kelas uji yang lupa diberi label tidak ikut terhapus; cocokkan
-- jumlah yang bertahan di laporan.
-- Semua terjadi dalam satu perintah: berhasil seluruhnya atau tidak sama sekali.

do $bersihkan$
declare
  v_kosongkan text[] := array[
    'academic_supervision_events', 'academic_supervisions', 'account_relationship_events',
    'announcements', 'assessment_result_events', 'assessment_results', 'assessments',
    'attendance_changes', 'attendance_imports', 'attendance_records', 'attendance_sessions',
    'class_enrollments', 'class_materials', 'client_errors', 'communication_messages', 'deletion_requests', 'document_reviews',
    'document_versions', 'guardian_absence_reports', 'habit_events', 'habit_records',
    'lesson_schedule_events', 'lesson_schedules', 'notifications',
    'parent_student_relationships', 'schedule_proposals', 'school_calendar_events',
    'school_document_events', 'school_documents', 'student_data_change_events',
    'student_data_change_requests', 'students', 'task_feedback',
    'task_feedback_events', 'task_submissions', 'teacher_assignments', 'teacher_attendance', 'teacher_attendance_corrections',
    'teacher_attendance_events', 'teacher_document_types', 'teachers', 'teaching_journals',
    'teaching_module_events', 'teaching_modules'];
  -- Data bawaan migration, lalu tabel akun dan data dasar yang barisnya dipilah di bawah.
  v_pertahankan text[] := array[
    'document_categories', 'grading_settings', 'habit_catalog', 'retention_policies',
    'teacher_attendance_status_types', 'profiles', 'profile_role_changes',
    'account_identity_verifications', 'security_audit_events', 'school_settings',
    'academic_years', 'semesters', 'subjects', 'school_classes'];
  v_tahun_uji uuid[];
  v_dasar text;
  v_email text[];
  v_tetap uuid[];
  v_hapus uuid[];
  v_mode text := coalesce(current_setting('uji.mode', true), '');
  v_setuju text := coalesce(current_setting('uji.setuju_hapus_akun', true), '');
  v_ada text[];
  v_teks text;
  v_jumlah bigint;
  v_tabel text;
  v_isi text := '';
  v_berkas bigint;
begin
  select array_agg(distinct lower(btrim(e))) into v_email
  from unnest(string_to_array(coalesce(current_setting('uji.akun_tetap', true), ''), ',')) e
  where btrim(e) <> '';
  if v_email is null then
    raise exception 'uji.akun_tetap kosong. Isi email administrator dan kepala sekolah yang harus bertahan.';
  end if;

  select string_agg(e, ', ') into v_teks from unnest(v_email) e
  where not exists (select 1 from auth.users u where lower(u.email) = e);
  if v_teks is not null then
    raise exception 'Email ini tidak ditemukan: %. Periksa ejaannya.', v_teks;
  end if;

  select array_agg(u.id) into v_tetap from auth.users u where lower(u.email) = any(v_email);
  select coalesce(array_agg(u.id), '{}') into v_hapus from auth.users u where u.id <> all(v_tetap);

  -- Administrator hanya bisa dibuat lewat prosedur SQL, jadi tidak pernah akun uji.
  select string_agg(coalesce(u.email, u.id::text), ', ') into v_teks
  from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'administrator' and p.id = any(v_hapus);
  if v_teks is not null then
    raise exception 'Administrator ini tidak ada di uji.akun_tetap: %.', v_teks;
  end if;

  select array_agg(c.relname::text order by c.relname) into v_ada
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p');
  select string_agg(t, ', ') into v_teks from unnest(v_ada) t
  where t <> all(v_kosongkan) and t <> all(v_pertahankan);
  if v_teks is not null then
    raise exception 'Tabel belum dikenal skrip: %. Tentukan dulu apakah isinya dihapus.', v_teks;
  end if;

  -- Hanya kode dan UID yang disebut, supaya nama orang tidak masuk log database.
  select string_agg(x, ', ') into v_teks from (
    select 'akun ' || p.id as x from public.profiles p
      where p.id = any(v_hapus) and coalesce(p.full_name, '') not ilike '%data contoh%'
    union all
    select 'guru ' || t.code from public.teachers t where t.name not ilike '%data contoh%'
    union all
    select 'murid ' || s.code from public.students s where s.name not ilike '%data contoh%'
  ) tanpa_label;
  if v_teks is not null then
    raise exception 'Ada data tanpa label "Data Contoh", mungkin data nyata: %.', v_teks;
  end if;

  select coalesce(array_agg(id), '{}') into v_tahun_uji
  from public.academic_years where name ilike '%data contoh%';

  -- UAT boleh mengubah data dasar lewat aplikasi. Kembalikan dulu, baru bersihkan.
  if exists (select 1 from public.school_settings where name ilike '%data contoh%') then
    raise exception 'Identitas sekolah masih berlabel "Data Contoh". Kembalikan nama aslinya di halaman Data sekolah.';
  end if;
  if not exists (select 1 from public.academic_years where is_active and id <> all(v_tahun_uji)) then
    raise exception 'Tidak ada tahun ajaran asli yang aktif. Aktifkan lagi di halaman Data sekolah.';
  end if;
  if not exists (select 1 from public.semesters s join public.academic_years y on y.id = s.academic_year_id
      where s.is_active and y.is_active and y.id <> all(v_tahun_uji)) then
    raise exception 'Tidak ada semester aktif di tahun ajaran asli. Aktifkan lagi di halaman Data sekolah.';
  end if;

  if v_mode <> 'hapus' then
    select string_agg(format('%s: %s tahun ajaran, %s semester, %s mata pelajaran, %s kelas',
        case when uji then 'dihapus' else 'bertahan' end,
        (select count(*) from public.academic_years where (id = any(v_tahun_uji)) = uji),
        (select count(*) from public.semesters where (academic_year_id = any(v_tahun_uji)) = uji),
        (select count(*) from public.subjects where (name ilike '%data contoh%') = uji),
        (select count(*) from public.school_classes
          where (name ilike '%data contoh%' or academic_year_id = any(v_tahun_uji)) = uji)), '; ' order by uji)
      into v_dasar from unnest(array[false, true]) uji;
    foreach v_tabel in array v_kosongkan loop
      continue when v_tabel <> all(v_ada);
      execute format('select count(*) from public.%I', v_tabel) into v_jumlah;
      if v_jumlah > 0 then v_isi := v_isi || format('%s %s, ', v_tabel, v_jumlah); end if;
    end loop;
    select count(*) into v_berkas from storage.objects;
    select string_agg(format('%s (%s)', coalesce(u.email, u.id::text), coalesce(p.role, 'tanpa profil')), ', ' order by u.email)
      into v_teks from auth.users u left join public.profiles p on p.id = u.id where u.id = any(v_hapus);
    raise exception 'PERIKSA SAJA, tidak ada yang dihapus. Akan dihapus % akun: %. Isi tabel: %. Data dasar %. Berkas Storage yang dihapus manual: %.',
      cardinality(v_hapus), coalesce(v_teks, '-'), coalesce(nullif(rtrim(v_isi, ', '), ''), 'kosong'), v_dasar, v_berkas;
  end if;

  if v_setuju <> cardinality(v_hapus)::text then
    raise exception 'Jumlah akun yang disetujui (%) tidak sama dengan yang akan dihapus (%). Periksa ulang daftarnya.',
      coalesce(nullif(v_setuju, ''), 'kosong'), cardinality(v_hapus);
  end if;

  -- Satu TRUNCATE tanpa CASCADE: gagal bila ada tabel lain yang masih merujuk.
  select string_agg(format('public.%I', t), ', ') into v_teks
  from unnest(v_kosongkan) t where t = any(v_ada);
  execute 'truncate table ' || v_teks;

  delete from public.school_classes where name ilike '%data contoh%' or academic_year_id = any(v_tahun_uji);
  delete from public.subjects where name ilike '%data contoh%';
  delete from public.semesters where academic_year_id = any(v_tahun_uji);
  delete from public.academic_years where id = any(v_tahun_uji);

  -- Harus sebelum akunnya: kejadian sessions_revoked wajib punya sasaran, jadi
  -- ON DELETE SET NULL pada kolom itu ditolak CHECK.
  delete from public.security_audit_events
  where actor_id = any(v_hapus) or target_profile_id = any(v_hapus);
  delete from auth.users where id = any(v_hapus);
end
$bersihkan$;

select (select count(*) from auth.users) as akun_tersisa,
       (select count(*) from public.students) as murid,
       (select count(*) from public.teachers) as guru,
       (select count(*) from public.subjects) as mata_pelajaran,
       (select count(*) from public.school_classes) as kelas,
       (select count(*) from storage.objects) as berkas_storage_perlu_dihapus_manual;
