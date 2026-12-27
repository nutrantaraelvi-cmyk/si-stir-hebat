begin;

-- Guru yang mengampu dua mapel atau lebih di kelas yang sama tidak bisa
-- mengonfirmasi laporan ketidakhadiran wali: join ke teacher_assignments
-- menghasilkan satu baris per mapel, sehingga satu catatan absensi terhitung ganda
-- dan ditolak 55000 "ambiguous". Penugasan sekarang diperiksa dengan EXISTS, jadi
-- yang dihitung hanya catatan absensi. Aturan lain tidak berubah.
create or replace function public.review_guardian_absence_report(
  target_id uuid, expected_revision integer, decision text, note text,
  absence_kind text default null
)
returns public.guardian_absence_reports
language plpgsql security definer set search_path='' as $$
declare
  report public.guardian_absence_reports;
  result public.guardian_absence_reports;
  final_kind text;
  target_session uuid;
  target_record uuid;
  attendance_revision integer;
  matching_records integer;
begin
  if decision is null or decision not in ('confirmed','rejected')
    or char_length(btrim(coalesce(note,''))) not between 1 and 1000
    or (absence_kind is not null and absence_kind not in ('sick','excused')) then
    raise exception 'Invalid review decision' using errcode='22023';
  end if;
  if not school_private.can_review_guardian_absence(target_id) then
    raise exception 'Teacher assignment required' using errcode='42501';
  end if;

  select r.* into report
  from public.guardian_absence_reports r
  where r.id=target_id
  for update;
  if report.id is null or report.revision <> expected_revision
    or report.status <> 'submitted' then
    raise exception 'Revision changed or report is not reviewable' using errcode='40001';
  end if;

  -- Laporan lama tanpa jenis (NULL) yang masih menunggu dicatat Izin bila guru
  -- tidak memilih jenis.
  final_kind := case when decision='confirmed'
    then coalesce(review_guardian_absence_report.absence_kind, report.absence_kind, 'excused')
    else coalesce(report.absence_kind, 'excused') end;

  if decision='confirmed' then
    -- Nilai pertama tiap array hanya dipakai bila tepat satu catatan cocok.
    select count(*)::integer, (array_agg(s.id))[1], (array_agg(ar.id))[1], (array_agg(ar.revision))[1]
      into matching_records, target_session, target_record, attendance_revision
    from public.attendance_sessions s
    join public.attendance_records ar on ar.session_id=s.id and ar.student_id=report.student_id
    join public.school_classes c on c.id=s.class_id and c.is_active
    join public.class_enrollments e on e.id=ar.enrollment_id and e.student_id=report.student_id and e.class_id=s.class_id
    where s.held_on=report.report_date
      and exists (
        select 1 from public.teacher_assignments a
        join public.subjects sub on sub.id=a.subject_id and sub.is_active
        join public.teachers t on t.id=a.teacher_id and t.is_active and t.profile_id=(select auth.uid())
        where a.class_id=c.id and a.is_active
      );

    if matching_records=0 then
      raise exception 'An attendance session and roster are required for this report date'
        using errcode='55000';
    end if;
    if matching_records<>1 then
      raise exception 'Attendance session is ambiguous for this student and report date'
        using errcode='55000';
    end if;

    perform school_private.save_attendance(
      target_session,
      jsonb_build_array(jsonb_build_object(
        'id',target_record,
        'revision',attendance_revision,
        'status',final_kind,
        'reason',left('Verifikasi laporan wali: ' || btrim(note),300)
      ))
    );
  end if;

  update public.guardian_absence_reports r
    set status=decision, teacher_note=btrim(note), teacher_id=t.id,
        absence_kind=final_kind,
        revision=r.revision+1, updated_at=now()
    from public.teachers t
    where r.id=target_id and r.revision=expected_revision
      and r.status='submitted'
      and t.profile_id=(select auth.uid()) and t.is_active
    returning r.* into result;
  if result.id is null then raise exception 'Revision changed' using errcode='40001'; end if;
  return result;
end;
$$;

commit;
