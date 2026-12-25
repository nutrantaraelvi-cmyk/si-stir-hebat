begin;

-- Guru yang lupa absen keluar mengajukan jam keluar saja (KASUS_TEPI_PERAN G-13), tetapi
-- pengajuan itu selalu ditolak 22023 karena usulan jam masuk ikut diwajibkan. Jam yang
-- tidak diusulkan sekarang berarti "tetap seperti yang tercatat", sesuai coalesce yang
-- sudah dipakai review_teacher_attendance_correction. Browser tidak mengirim ulang jam
-- masuk lama: bila ada dua koreksi untuk hari yang sama, persetujuan koreksi kedua akan
-- menimpa jam masuk hasil koreksi pertama.
alter table public.teacher_attendance_corrections
  drop constraint teacher_attendance_corrections_check1,
  add constraint teacher_attendance_corrections_check1
    check (proposed_check_out_at is null or proposed_check_in_at is null or proposed_check_out_at >= proposed_check_in_at);

create or replace function public.request_teacher_attendance_correction(
  requested_id uuid, requested_day date, proposed_check_in timestamptz,
  proposed_check_out timestamptz, requested_reason text
)
returns public.teacher_attendance_corrections
language plpgsql security definer set search_path='' as $$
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
  -- Urutan jam dicek terhadap hasil akhirnya. Tanpa ini usulan yang bertabrakan dengan
  -- jam tercatat diterima, lalu tidak pernah bisa disetujui (23514).
  if coalesce(proposed_check_out,attendance_row.check_out_at)<coalesce(proposed_check_in,attendance_row.check_in_at) then
    raise exception 'Check-out precedes check-in' using errcode='22023';
  end if;
  insert into public.teacher_attendance_corrections(request_id,attendance_id,requester_profile_id,proposed_check_in_at,proposed_check_out_at,reason)
    values(requested_id,attendance_row.id,actor,proposed_check_in,proposed_check_out,btrim(requested_reason)) returning * into result;
  insert into public.teacher_attendance_events(attendance_id,correction_id,event_type,old_check_in_at,new_check_in_at,old_check_out_at,new_check_out_at,reason)
    values(attendance_row.id,result.id,'correction_submitted',attendance_row.check_in_at,proposed_check_in,attendance_row.check_out_at,proposed_check_out,btrim(requested_reason));
  return result;
end;
$$;

commit;
