begin;

-- Guru perlu tahu mengapa koreksinya ditolak (D31 no. 31, celah K-12). Isi fungsi sama dengan
-- 20261230090000; yang bertambah hanya syarat catatan minimal 5 karakter saat menolak, seperti
-- pada modul ajar dan dokumen sekolah.
create or replace function public.review_teacher_attendance_correction(target_id uuid,expected_revision integer,decision text,note text)
returns public.teacher_attendance_corrections
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := (select auth.uid());
  correction public.teacher_attendance_corrections;
  attendance_row public.teacher_attendance;
  recorded_id uuid;
  result public.teacher_attendance_corrections;
begin
  if actor is null or not exists(select 1 from public.profiles p where p.id=actor and p.role='principal') then
    raise exception 'Principal approval required' using errcode='42501';
  end if;
  if decision not in ('approved','rejected') or char_length(btrim(coalesce(note,'')))>1000 then
    raise exception 'Invalid correction review' using errcode='22023';
  end if;
  if decision='rejected' and char_length(regexp_replace(coalesce(note,''),'^\s+|\s+$','','g'))<5 then
    raise exception 'Rejection note required' using errcode='22023';
  end if;
  select * into correction from public.teacher_attendance_corrections c where c.id=target_id and c.status='pending' and c.revision=expected_revision for update;
  if correction.id is null then raise exception 'Correction revision changed' using errcode='40001'; end if;
  recorded_id := correction.attendance_id;
  if decision='approved' then
    -- Dicari per hari, bukan per attendance_id: guru bisa saja absen masuk sesudah mengajukan.
    select * into attendance_row from public.teacher_attendance a
      where a.teacher_profile_id=correction.requester_profile_id and a.attendance_on=correction.attendance_on for update;
    if attendance_row.id is null then
      insert into public.teacher_attendance(teacher_profile_id,attendance_on,check_in_at,check_out_at,check_in_request_id)
        values(correction.requester_profile_id,correction.attendance_on,correction.proposed_check_in_at,correction.proposed_check_out_at,gen_random_uuid())
        returning id into recorded_id;
    else
      recorded_id := attendance_row.id;
      update public.teacher_attendance a set check_in_at=coalesce(correction.proposed_check_in_at,a.check_in_at),
        check_out_at=coalesce(correction.proposed_check_out_at,a.check_out_at),revision=a.revision+1,updated_at=now()
        where a.id=attendance_row.id;
    end if;
  end if;
  update public.teacher_attendance_corrections c set status=decision,reviewed_by=actor,reviewed_at=now(),review_note=btrim(coalesce(note,'')),revision=c.revision+1,attendance_id=recorded_id
    where c.id=target_id returning * into result;
  insert into public.teacher_attendance_events(attendance_id,correction_id,event_type,old_check_in_at,new_check_in_at,old_check_out_at,new_check_out_at,reason)
    values(recorded_id,correction.id,case when decision='approved' then 'correction_approved' else 'correction_rejected' end,
      attendance_row.check_in_at,coalesce(correction.proposed_check_in_at,attendance_row.check_in_at),
      attendance_row.check_out_at,coalesce(correction.proposed_check_out_at,attendance_row.check_out_at),correction.reason);
  return result;
end;
$$;

commit;
