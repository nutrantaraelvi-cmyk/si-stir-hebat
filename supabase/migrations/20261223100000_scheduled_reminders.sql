begin;

-- Pengingat terjadwal dalam aplikasi (notifikasi hanya di aplikasi, keputusan D7).
--
-- Empat jenis, masing-masing dijalankan pg_cron sekali sehari dan hanya pada
-- hari sekolah (Senin-Sabtu di dalam tahun ajaran aktif, bukan tanggal berjenis 'libur' di
-- kalender sekolah; libur semester perlu dicatat sebagai rentang 'libur'):
--   pending_review 07.00 WITA  guru: laporan ketidakhadiran wali belum diverifikasi;
--                              kepala sekolah: koreksi absensi guru belum diputuskan;
--                              administrator: pendaftar (email terverifikasi) belum diberi peran.
--                              Hanya yang menunggu lebih dari 2 hari; satu ringkasan per penerima per hari.
--   attendance     09.00 WITA  guru yang berjadwal mengajar di kelas hari itu bila sesi absensi
--                              kelas tersebut belum dibuat.
--   task_deadline  16.00 WITA  murid dan wali tertaut untuk tugas terbit yang tenggatnya sampai
--                              hari sekolah berikutnya dan belum dikumpulkan.
--   habit          19.00 WITA  wali yang anaknya belum punya catatan 7 Kebiasaan hari itu (D6:
--                              ajakan positif, tanpa nada menegur).
--
-- Tanggal sekolah dihitung dalam WITA (keputusan 23 Desember 2026). Pada jam-jam di atas
-- tanggalnya sama dengan tanggal Asia/Jakarta yang dipakai kolom tanggal lain.
-- event_key memuat tanggal sehingga menjalankan ulang pada hari yang sama tidak membuat
-- notifikasi ganda (notifications_recipient_event_unique).
-- Isi notifikasi umum: tanpa nama murid, judul tugas, alasan, atau catatan.
-- pg_cron berjalan tanpa JWT, jadi aturan penerima ditulis ulang dengan join eksplisit
-- yang setara dengan fungsi izin berbasis auth.uid().

alter table public.notifications drop constraint notifications_category_check;
alter table public.notifications add constraint notifications_category_check
  check (category in ('announcement','absence_report','supervision','assessment','document','teaching_module','communication','learning','teacher_attendance','schedule','account','habit','attendance','system'));
alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal','account','habit_record','student_data_change','school_class','student'));

create function school_private.is_school_day(target_date date) returns boolean
language sql stable security definer set search_path='' as $$
  select target_date is not null
    and extract(isodow from target_date) between 1 and 6
    and exists(select 1 from public.academic_years y
      where y.is_active and target_date between y.starts_on and y.ends_on)
    and not exists(select 1 from public.school_calendar_events e
      where e.kind='libur' and target_date between e.event_date and coalesce(e.end_date,e.event_date));
$$;

-- Hari sekolah pertama setelah target_date (maksimal 21 hari ke depan).
create function school_private.next_school_day(target_date date) returns date
language sql stable security definer set search_path='' as $$
  select coalesce(
    (select d::date from generate_series(target_date+1, target_date+21, interval '1 day') d
      where school_private.is_school_day(d::date) order by d limit 1),
    target_date+1);
$$;

create function school_private.remind_missing_attendance(target_date date) returns integer
language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select distinct p.id,'attendance','important','Absensi kelas hari ini belum diisi',
      'Ada kelas terjadwal hari ini yang absensinya belum dicatat. Buka halaman Absensi untuk mengisinya.',
      'school_class',c.id,'reminder:attendance:'||c.id::text||':'||target_date::text
    from public.lesson_schedules ls
    join public.teacher_assignments a on a.id=ls.assignment_id and a.is_active
    join public.teachers t on t.id=a.teacher_id and t.is_active
    join public.profiles p on p.id=t.profile_id and p.role='teacher'
    join public.school_classes c on c.id=a.class_id and c.is_active
    join public.subjects s on s.id=a.subject_id and s.is_active
    join public.academic_years y on y.id=c.academic_year_id and target_date between y.starts_on and y.ends_on
    where ls.is_active and ls.weekday=extract(isodow from target_date)
      and target_date between ls.effective_from and ls.effective_until
      and not exists(select 1 from public.attendance_sessions x where x.class_id=c.id and x.held_on=target_date)
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

create function school_private.remind_task_deadlines(target_date date) returns integer
language plpgsql security definer set search_path='' as $$
declare
  inserted integer;
  last_due date := school_private.next_school_day(target_date);
begin
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select distinct audience.id,'learning','important','Tenggat tugas sudah dekat',
      'Ada tugas kelas yang tenggatnya hari sekolah berikutnya dan belum dikumpulkan.',
      'class_material',m.id,'reminder:task_due:'||m.id::text||':'||target_date::text
    from public.class_materials m
    join public.school_classes c on c.id=m.class_id and c.is_active
    join public.class_enrollments e on e.class_id=m.class_id and e.is_active
    cross join lateral school_private.student_audience(e.student_id) audience(id)
    where m.kind='task' and m.status='published'
      and m.due_on > target_date and m.due_on <= last_due
      and not exists(select 1 from public.task_submissions x where x.task_id=m.id and x.student_id=e.student_id)
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

create function school_private.remind_pending_reviews(as_of timestamptz) returns integer
language plpgsql security definer set search_path='' as $$
declare
  target_date date := (as_of at time zone 'Asia/Makassar')::date;
  waited_since timestamptz := as_of - interval '2 days';
  step integer;
  inserted integer := 0;
begin
  -- Guru yang ditugaskan di kelas aktif murid (setara can_review_guardian_absence).
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select q.teacher_profile,'absence_report','important','Laporan ketidakhadiran menunggu verifikasi',
      'Ada '||q.total::text||' laporan ketidakhadiran wali yang menunggu verifikasi lebih dari 2 hari.',
      'absence_report',q.oldest,'reminder:review:absence_report:'||target_date::text
    from (
      select p.id teacher_profile, count(distinct r.id) total,
        (array_agg(r.id order by r.created_at, r.id))[1] oldest
      from public.guardian_absence_reports r
      join public.class_enrollments e on e.student_id=r.student_id and e.is_active
      join public.teacher_assignments a on a.class_id=e.class_id and a.is_active
      join public.teachers t on t.id=a.teacher_id and t.is_active
      join public.profiles p on p.id=t.profile_id and p.role='teacher'
      where r.status='submitted' and r.created_at <= waited_since
      group by p.id
    ) q
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics step = row_count;
  inserted := inserted + step;

  -- Kepala sekolah memutuskan koreksi absensi guru.
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select p.id,'teacher_attendance','important','Koreksi absensi guru menunggu keputusan',
      'Ada '||q.total::text||' pengajuan koreksi absensi guru yang menunggu persetujuan lebih dari 2 hari.',
      'teacher_attendance_correction',q.oldest,'reminder:review:teacher_attendance_correction:'||target_date::text
    from (
      select count(*) total, (array_agg(c.id order by c.created_at, c.id))[1] oldest
      from public.teacher_attendance_corrections c
      where c.status='pending' and c.created_at <= waited_since
    ) q
    join public.profiles p on p.role='principal'
    where q.total > 0
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics step = row_count;
  inserted := inserted + step;

  -- Administrator menetapkan peran; hanya pendaftar yang emailnya sudah terverifikasi (D9),
  -- dihitung sejak akun dapat diproses.
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select p.id,'account','important','Pendaftar menunggu penetapan peran',
      'Ada '||q.total::text||' pendaftar yang menunggu penetapan peran lebih dari 2 hari.',
      'account',q.oldest,'reminder:review:account:'||target_date::text
    from (
      select count(*) total, (array_agg(pp.id order by greatest(pp.created_at,u.email_confirmed_at), pp.id))[1] oldest
      from public.profiles pp
      join auth.users u on u.id=pp.id and u.email_confirmed_at is not null
      where pp.role='pending' and greatest(pp.created_at,u.email_confirmed_at) <= waited_since
    ) q
    join public.profiles p on p.role='administrator'
    where q.total > 0
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics step = row_count;
  return inserted + step;
end;
$$;

create function school_private.remind_habit_checklist(target_date date) returns integer
language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  -- Wali tertaut dengan murid aktif (setara can_write_habits).
  insert into public.notifications(recipient_profile_id,category,priority,title,body,reference_type,reference_id,event_key)
  select q.parent_profile,'habit','normal','Waktunya mencatat 7 Kebiasaan',
      'Yuk catat 7 Kebiasaan anak hari ini. Setiap kebiasaan baik layak diapresiasi.',
      'student',q.first_student,'reminder:habit:'||target_date::text
    from (
      select p.id parent_profile, (array_agg(s.id order by s.id))[1] first_student
      from public.parent_student_relationships r
      join public.profiles p on p.id=r.parent_profile_id and p.role='parent'
      join public.students s on s.id=r.student_id and s.is_active
      where not exists(select 1 from public.habit_records h where h.student_id=s.id and h.record_date=target_date)
      group by p.id
    ) q
  on conflict (recipient_profile_id,event_key) do nothing;
  get diagnostics inserted = row_count;
  return inserted;
end;
$$;

-- Titik masuk pg_cron. Mengembalikan jumlah notifikasi baru (0 di luar hari sekolah).
create function school_private.run_scheduled_reminders(target_kind text, as_of timestamptz default now())
returns integer
language plpgsql security definer set search_path='' as $$
declare target_date date := (as_of at time zone 'Asia/Makassar')::date;
begin
  if target_kind is null or target_kind not in ('pending_review','attendance','task_deadline','habit') then
    raise exception 'Unknown reminder kind' using errcode='22023';
  end if;
  if as_of is null then raise exception 'Reminder time is required' using errcode='22023'; end if;
  if not school_private.is_school_day(target_date) then return 0; end if;
  return case target_kind
    when 'pending_review' then school_private.remind_pending_reviews(as_of)
    when 'attendance' then school_private.remind_missing_attendance(target_date)
    when 'task_deadline' then school_private.remind_task_deadlines(target_date)
    else school_private.remind_habit_checklist(target_date)
  end;
end;
$$;

revoke all on function school_private.is_school_day(date), school_private.next_school_day(date),
  school_private.remind_missing_attendance(date), school_private.remind_task_deadlines(date),
  school_private.remind_pending_reviews(timestamptz), school_private.remind_habit_checklist(date),
  school_private.run_scheduled_reminders(text, timestamptz) from public, anon, authenticated;

comment on function school_private.run_scheduled_reminders(text, timestamptz) is
  'Pengingat terjadwal (pg_cron): pending_review, attendance, task_deadline, habit. Hanya hari sekolah WITA; idempoten per hari.';

-- Jadwal pg_cron dalam UTC. Dilewati bila ekstensi tidak tersedia (mis. PGlite untuk tes).
do $migration$
begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('si-stir-pengingat-tinjauan', '0 23 * * *', $job$select school_private.run_scheduled_reminders('pending_review')$job$);
    perform cron.schedule('si-stir-pengingat-absensi', '0 1 * * *', $job$select school_private.run_scheduled_reminders('attendance')$job$);
    perform cron.schedule('si-stir-pengingat-tugas', '0 8 * * *', $job$select school_private.run_scheduled_reminders('task_deadline')$job$);
    perform cron.schedule('si-stir-pengingat-kebiasaan', '0 11 * * *', $job$select school_private.run_scheduled_reminders('habit')$job$);
  end if;
end;
$migration$;

commit;
