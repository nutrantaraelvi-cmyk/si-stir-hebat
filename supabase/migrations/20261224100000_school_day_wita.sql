begin;

-- Batas "hari ini" di database pindah ke WITA (Asia/Makassar, UTC+8).
--
-- SDN 03 Wonosari (Boalemo, Gorontalo) memakai WITA. Tampilan aplikasi sudah WITA,
-- tetapi trigger dan RPC masih memotong hari pada tengah malam Asia/Jakarta (UTC+7),
-- sehingga pukul 00.00-01.00 WITA dianggap masih "kemarin". Keputusan pemilik
-- 24 Desember 2026: semua batas hari memakai WITA. Frontend (schoolToday) pindah
-- bersamaan; migration ini harus sampai di hosted sebelum atau bersama frontend,
-- karena held_on absensi/jurnal dibandingkan dengan sama persis.
--
-- Isi fungsi di bawah adalah definisi terbaru hasil replay semua migration,
-- dengan hanya 'Asia/Jakarta' diganti 'Asia/Makassar'. create or replace
-- mempertahankan owner, grant, dan trigger yang sudah ada.

CREATE OR REPLACE FUNCTION public.record_teacher_attendance(requested_action text, requested_id uuid)
 RETURNS public.teacher_attendance
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := (select auth.uid());
  today_local date := (now() at time zone 'Asia/Makassar')::date;
  result public.teacher_attendance;
  existing public.teacher_attendance;
begin
  if actor is null or not exists(select 1 from public.profiles p join public.teachers t on t.profile_id=p.id and t.is_active where p.id=actor and p.role='teacher') then
    raise exception 'Active teacher profile required' using errcode='42501';
  end if;
  if requested_action not in ('check_in','check_out') or requested_id is null then
    raise exception 'Invalid attendance request' using errcode='22023';
  end if;
  select * into existing from public.teacher_attendance a where a.check_in_request_id=requested_id or a.check_out_request_id=requested_id;
  if existing.id is not null then
    if existing.teacher_profile_id=actor and ((requested_action='check_in' and existing.check_in_request_id=requested_id) or (requested_action='check_out' and existing.check_out_request_id=requested_id)) then return existing; end if;
    raise exception 'Request ID already used' using errcode='23505';
  end if;
  if requested_action='check_in' then
    insert into public.teacher_attendance(teacher_profile_id,attendance_on,check_in_at,check_in_request_id)
      values(actor,today_local,now(),requested_id) returning * into result;
  else
    update public.teacher_attendance a set check_out_at=now(),check_out_request_id=requested_id,revision=a.revision+1,updated_at=now()
      where a.teacher_profile_id=actor and a.attendance_on=today_local and a.check_in_at is not null and a.check_out_at is null
      returning * into result;
    if result.id is null then raise exception 'Check-in record not found or already closed' using errcode='P0002'; end if;
  end if;
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_teacher_attendance_correction(requested_id uuid, requested_day date, proposed_check_in timestamp with time zone, proposed_check_out timestamp with time zone, requested_reason text)
 RETURNS public.teacher_attendance_corrections
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := (select auth.uid());
  attendance_row public.teacher_attendance;
  result public.teacher_attendance_corrections;
begin
  if actor is null or not exists(select 1 from public.profiles p join public.teachers t on t.profile_id=p.id and t.is_active where p.id=actor and p.role='teacher') then
    raise exception 'Active teacher profile required' using errcode='42501';
  end if;
  if requested_id is null or requested_day is null or requested_day>(now() at time zone 'Asia/Makassar')::date
     or char_length(btrim(coalesce(requested_reason,''))) not between 5 and 1000
     or (proposed_check_in is null and proposed_check_out is null)
     or (proposed_check_out is not null and (proposed_check_in is null or proposed_check_out<proposed_check_in))
     or (proposed_check_in is not null and (proposed_check_in at time zone 'Asia/Makassar')::date<>requested_day)
     or (proposed_check_out is not null and (proposed_check_out at time zone 'Asia/Makassar')::date<>requested_day) then
    raise exception 'Invalid correction request' using errcode='22023';
  end if;
  select * into result from public.teacher_attendance_corrections c where c.request_id=requested_id;
  if result.id is not null then
    if result.requester_profile_id=actor then return result; end if;
    raise exception 'Request ID already used' using errcode='23505';
  end if;
  select * into attendance_row from public.teacher_attendance a where a.teacher_profile_id=actor and a.attendance_on=requested_day for update;
  if attendance_row.id is null then raise exception 'Teacher attendance record not found' using errcode='P0002'; end if;
  insert into public.teacher_attendance_corrections(request_id,attendance_id,requester_profile_id,proposed_check_in_at,proposed_check_out_at,reason)
    values(requested_id,attendance_row.id,actor,proposed_check_in,proposed_check_out,btrim(requested_reason)) returning * into result;
  insert into public.teacher_attendance_events(attendance_id,correction_id,event_type,old_check_in_at,new_check_in_at,old_check_out_at,new_check_out_at,reason)
    values(attendance_row.id,result.id,'correction_submitted',attendance_row.check_in_at,proposed_check_in,attendance_row.check_out_at,proposed_check_out,btrim(requested_reason));
  return result;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_assessment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare first_day date; last_day date;
begin
  if new.author_id is distinct from (select auth.uid()) or not school_private.can_write_journal(new.assignment_id) then
    raise exception 'Assigned teacher required' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    -- Only internal triggers can write revision/count columns (no client column grants).
    if new.revision = old.revision + 1 and
      (new.title,new.assessment_type,new.held_on,new.maximum_score,new.status) is not distinct from
      (old.title,old.assessment_type,old.held_on,old.maximum_score,old.status) then
      new.updated_at := now();
      return new;
    end if;
    if old.status <> 'draft' then raise exception 'Published assessment metadata is fixed' using errcode = '23514'; end if;
    if exists(select 1 from public.assessment_results r where r.assessment_id = old.id and r.score > new.maximum_score) then
      raise exception 'Maximum score below existing results' using errcode = '23514';
    end if;
    if new.status = 'published' then
      if new.held_on > (now() at time zone 'Asia/Makassar')::date
        or not exists(select 1 from public.assessment_results r where r.assessment_id = old.id)
        or exists(select 1 from public.assessment_results r where r.assessment_id = old.id and r.score is null) then
        raise exception 'All participants must be graded before publication' using errcode = '23514';
      end if;
      new.published_at := now();
    end if;
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  select c.id,c.name,s.name,y.starts_on,y.ends_on into new.class_id,new.class_name,new.subject_name,first_day,last_day
    from public.teacher_assignments a join public.school_classes c on c.id = a.class_id
    join public.subjects s on s.id = a.subject_id join public.academic_years y on y.id = c.academic_year_id
    where a.id = new.assignment_id;
  if first_day is null or new.held_on not between first_day and last_day then
    raise exception 'Assessment date must be within the academic year' using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_attendance_session()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare first_day date; last_day date;
begin
  if (select auth.uid()) is null or new.created_by is distinct from (select auth.uid())
    or not school_private.can_manage_attendance(new.class_id) then
    raise exception 'Attendance requires an assigned teacher' using errcode='42501';
  end if;
  select y.starts_on,y.ends_on into first_day,last_day from public.school_classes c
    join public.academic_years y on y.id=c.academic_year_id where c.id=new.class_id for share of c;
  -- Enrollment history has no effective-date intervals yet. Do not infer old
  -- rosters by backdating a snapshot of today's active class membership.
  if new.held_on <> (now() at time zone 'Asia/Makassar')::date or new.held_on not between first_day and last_day then
    raise exception 'New attendance sessions must be today within the class academic year' using errcode='23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_class_task_due_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if old.status <> 'draft' and old.due_on is distinct from new.due_on then
    raise exception 'A published task deadline cannot change' using errcode = '23514';
  end if;

  if new.kind = 'task' and old.status = 'draft' and new.status = 'published'
      and new.due_on < (now() at time zone 'Asia/Makassar')::date then
    raise exception 'The task deadline must be today or later' using errcode = '23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_habits()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.record_date > (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Future observation not allowed' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.revision <> old.revision + 1 then
      raise exception 'Revision changed' using errcode = '40001';
    end if;

    if school_private.can_write_habits(old.student_id) then
      if (new.validation_status, new.validation_note) is distinct from
         (old.validation_status, old.validation_note) then
        raise insufficient_privilege using message = 'Habit validation requires an assigned teacher';
      end if;
      if (new.habits, new.notes) is distinct from (old.habits, old.notes) then
        new.validation_status := 'pending';
        new.validation_note := '';
        new.validated_by := null;
        new.validated_at := null;
      end if;
    else
      if not school_private.can_validate_habits(old.student_id)
         or (new.habits, new.notes) is distinct from (old.habits, old.notes) then
        raise insufficient_privilege using message = 'Only the linked guardian may edit the observation';
      end if;
      if new.validation_status = 'validated' then
        if btrim(new.validation_note) = '' then
          raise check_violation using message = 'A review note is required';
        end if;
        new.validated_by := (select auth.uid());
        new.validated_at := now();
      else
        new.validation_note := '';
        new.validated_by := null;
        new.validated_at := null;
      end if;
    end if;
  end if;

  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_task_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  select s.id, s.name into new.student_id, new.student_name
  from public.class_materials task
  join public.school_classes c on c.id = task.class_id and c.is_active
  join public.class_enrollments e on e.class_id = c.id and e.is_active
  join public.students s on s.id = e.student_id and s.is_active
  join public.profiles p on p.id = s.profile_id and p.role = 'student'
  where p.id = (select auth.uid()) and new.submitted_by = p.id
    and task.id = new.task_id and task.kind = 'task' and task.status = 'published'
    and task.due_on >= (now() at time zone 'Asia/Makassar')::date
  for share of task, c, e, s, p;
  if not found then
    raise exception 'Task is not open for this student' using errcode = '42501';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guard_teaching_journal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare first_day date; last_day date;
begin
  if new.created_by is distinct from (select auth.uid()) or not school_private.can_write_journal(new.assignment_id) then
    raise exception 'Journal requires its assigned teacher' using errcode='42501';
  end if;
  select y.starts_on,y.ends_on,c.name,s.name,t.name,y.name
    into first_day,last_day,new.class_name,new.subject_name,new.teacher_name,new.academic_year_name
    from public.teacher_assignments a join public.school_classes c on c.id=a.class_id
    join public.academic_years y on y.id=c.academic_year_id
    join public.subjects s on s.id=a.subject_id join public.teachers t on t.id=a.teacher_id
    where a.id=new.assignment_id;
  if first_day is null or new.held_on<>(now() at time zone 'Asia/Makassar')::date or new.held_on not between first_day and last_day then
    raise exception 'Journal must be today within the class academic year' using errcode='23514';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION school_private.guardian_absence_defaults()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.reason=btrim(new.reason); new.updated_at=now();
  if new.report_date > (now() at time zone 'Asia/Makassar')::date then
    raise exception 'Future report not allowed' using errcode='23514';
  end if;
  return new;
end; $function$;

CREATE OR REPLACE FUNCTION school_private.habit_weekly_summary(requested_week date, page_number integer, target_student uuid)
 RETURNS TABLE(student_id uuid, student_name text, days_expected integer, days_filled integer, days_missing integer, bangun_pagi integer, beribadah integer, berolahraga integer, makan_sehat integer, gemar_belajar integer, bermasyarakat integer, tidur_cepat integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  today_local date := (now() at time zone 'Asia/Makassar')::date;
  last_expected date;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if requested_week is null or extract(isodow from requested_week) <> 1 or requested_week > today_local then
    raise exception 'Week must start on a Monday no later than today' using errcode='22023';
  end if;
  if page_number is null or page_number < 0 or page_number > 10000 then
    raise exception 'Invalid page' using errcode='22023';
  end if;
  last_expected := least(requested_week + 6, today_local);

  return query
    select s.id, s.name,
      (last_expected-requested_week+1)::integer,
      count(h.id)::integer,
      ((last_expected-requested_week+1)-count(h.id))::integer,
      (count(h.id) filter (where coalesce(h.habits[1],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[2],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[3],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[4],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[5],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[6],false)))::integer,
      (count(h.id) filter (where coalesce(h.habits[7],false)))::integer
    from public.students s
    left join public.habit_records h on h.student_id=s.id and h.record_date between requested_week and last_expected
    where school_private.can_read_habits(s.id) and (target_student is null or s.id=target_student)
    group by s.id,s.name
    order by s.name,s.id
    limit 26 offset page_number*25;
end;
$function$;

-- Komentar skema ikut disesuaikan.
comment on column public.academic_supervision_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.academic_years.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.account_relationship_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.announcements.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.assessment_result_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.attendance_changes.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.attendance_imports.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.attendance_sessions.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.attendance_sessions.held_on is 'Tanggal absensi (Asia/Makassar).';
comment on column public.class_enrollments.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.communication_messages.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.deletion_requests.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.document_reviews.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.document_versions.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.guardian_absence_reports.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.habit_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.lesson_schedule_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.notifications.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.profiles.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.schedule_proposals.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.school_calendar_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.school_classes.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.school_document_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.school_documents.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.school_settings.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.security_audit_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.semesters.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.student_data_change_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.student_data_change_requests.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.students.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.subjects.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.task_feedback_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_assignments.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_attendance.attendance_on is 'Hari kerja (Asia/Makassar); unik per guru.';
comment on column public.teacher_attendance.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_attendance_corrections.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_attendance_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_attendance_status_types.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teacher_document_types.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teachers.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teaching_journals.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on column public.teaching_module_events.created_at is 'Waktu baris dibuat (timestamptz; tampilkan dalam Asia/Makassar).';
comment on function public.record_teacher_attendance(text,uuid) is 'Guru: check-in/check-out idempoten untuk hari ini (Asia/Makassar).';
comment on table public.teacher_attendance is 'Check-in/check-out harian guru (hari kerja Asia/Makassar).';

commit;
