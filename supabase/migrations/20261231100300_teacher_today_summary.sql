begin;

-- Pekerjaan guru hari ini (ALUR_GURU bagian 7): hitungan saja, tanpa data murid. Dijalankan
-- dengan hak pemanggil, jadi cakupannya mengikuti RLS guru. Pada hari libur sekolah absensi dan
-- jurnal tidak ditagih. lessons_today = 0 berarti tidak ada jadwal, bukan semua sudah beres.
create function public.teacher_today_summary() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  today date := (now() at time zone 'Asia/Makassar')::date;
  holiday boolean;
begin
  if not exists(
    select 1 from public.profiles p join public.teachers t on t.profile_id = p.id and t.is_active
    where p.id = actor and p.role = 'teacher'
  ) then
    raise exception 'Active teacher profile required' using errcode = '42501';
  end if;

  holiday := exists(
    select 1 from public.school_calendar_events c
    where c.kind = 'libur' and today between c.event_date and coalesce(c.end_date, c.event_date)
  );

  return (
    with lessons as materialized (
      select s.assignment_id, s.class_id from public.lesson_schedules s
      where not holiday and s.is_active and s.weekday = extract(isodow from today)::integer
        and today between s.effective_from and s.effective_until
        and school_private.can_write_journal(s.assignment_id)
    )
    select jsonb_build_object(
      'day', today,
      'is_holiday', holiday,
      'lessons_today', (select count(*) from lessons),
      'attendance', (
        select jsonb_build_object(
          'classes_today', count(*),
          'unopened', count(*) filter (where not exists(
            select 1 from public.attendance_sessions a where a.class_id = c.class_id and a.held_on = today))
        ) from (select distinct class_id from lessons) c
      ),
      'journals_missing', (
        select count(*) from (select distinct assignment_id from lessons) l
        where not exists(select 1 from public.teaching_journals j where j.assignment_id = l.assignment_id and j.held_on = today)
      ),
      'absence_reports_submitted', (select count(*) from public.guardian_absence_reports r where r.status = 'submitted'),
      'submissions_without_feedback', (
        select count(*) from public.task_submissions s
        where not exists(select 1 from public.task_feedback f where f.submission_id = s.id and f.status = 'published')
      ),
      'teaching_modules_returned', (select count(*) from public.teaching_modules m where m.author_id = actor and m.status = 'returned'),
      'school_documents_needs_revision', (select count(*) from public.school_documents d where d.owner_profile_id = actor and d.status = 'needs_revision'),
      'habits_pending', (select count(*) from public.habit_records h where h.validation_status = 'pending')
    )
  );
end;
$$;

comment on function public.teacher_today_summary() is 'Hitungan pekerjaan guru hari ini (WITA) sesuai cakupan RLS pemanggil. Hanya guru yang akunnya terhubung ke data guru aktif.';

revoke all on function public.teacher_today_summary() from public, anon, authenticated;
grant execute on function public.teacher_today_summary() to authenticated;

commit;
