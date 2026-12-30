begin;

-- Guru yang lupa absen masuk (atau tidak punya sinyal seharian) tidak punya baris di
-- teacher_attendance, sehingga koreksinya selalu ditolak P0002. Sekarang koreksi boleh
-- diajukan untuk hari tanpa catatan; barisnya baru dibuat saat kepala sekolah menyetujui.
-- Baris kosong sengaja tidak dibuat saat pengajuan: baris itu akan menolak absen masuk
-- hari yang sama (unik per guru dan hari) dan tertinggal bila koreksi ditolak.
alter table public.teacher_attendance_corrections add column attendance_on date;
update public.teacher_attendance_corrections c set attendance_on=a.attendance_on
  from public.teacher_attendance a where a.id=c.attendance_id;
alter table public.teacher_attendance_corrections
  alter column attendance_on set not null,
  alter column attendance_id drop not null,
  add constraint teacher_attendance_corrections_day_finite check (isfinite(attendance_on));

comment on column public.teacher_attendance_corrections.attendance_on is 'Hari kerja yang dikoreksi (Asia/Makassar).';
comment on column public.teacher_attendance_corrections.attendance_id is 'Absensi yang dikoreksi; NULL selama hari itu belum punya catatan.';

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
  -- Tanpa catatan, jam masuk wajib diusulkan: absensi tidak boleh berisi jam keluar saja.
  if attendance_row.id is null and proposed_check_in is null then
    raise exception 'Teacher attendance record not found' using errcode='P0002';
  end if;
  -- Urutan jam dicek terhadap hasil akhirnya. Tanpa ini usulan yang bertabrakan dengan
  -- jam tercatat diterima, lalu tidak pernah bisa disetujui (23514).
  if coalesce(proposed_check_out,attendance_row.check_out_at)<coalesce(proposed_check_in,attendance_row.check_in_at) then
    raise exception 'Check-out precedes check-in' using errcode='22023';
  end if;
  insert into public.teacher_attendance_corrections(request_id,attendance_id,attendance_on,requester_profile_id,proposed_check_in_at,proposed_check_out_at,reason)
    values(requested_id,attendance_row.id,requested_day,actor,proposed_check_in,proposed_check_out,btrim(requested_reason)) returning * into result;
  insert into public.teacher_attendance_events(attendance_id,correction_id,event_type,old_check_in_at,new_check_in_at,old_check_out_at,new_check_out_at,reason)
    values(attendance_row.id,result.id,'correction_submitted',attendance_row.check_in_at,proposed_check_in,attendance_row.check_out_at,proposed_check_out,btrim(requested_reason));
  return result;
end;
$$;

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

-- Baris yang dibuat lewat persetujuan bukan absen masuk oleh guru, jadi jejaknya dibedakan.
create or replace function school_private.audit_teacher_attendance() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    insert into public.teacher_attendance_events(attendance_id,event_type,new_check_in_at,new_check_out_at)
      values(new.id,case when new.teacher_profile_id=(select auth.uid()) then 'check_in' else 'corrected' end,new.check_in_at,new.check_out_at);
  elsif old.check_in_at is distinct from new.check_in_at or old.check_out_at is distinct from new.check_out_at then
    insert into public.teacher_attendance_events(attendance_id,event_type,old_check_in_at,new_check_in_at,old_check_out_at,new_check_out_at)
      values(new.id,case when old.check_out_at is null and new.check_out_at is not null then 'check_out' else 'corrected' end,
        old.check_in_at,new.check_in_at,old.check_out_at,new.check_out_at);
  end if;
  return new;
end;
$$;

commit;
