begin;

-- Bila internet mati seharian, absensi kelas dan jurnal hari itu tidak bisa dicatat sama
-- sekali. Keputusan pemilik 30 Desember 2026: boleh disusulkan sampai 3 hari dengan alasan.
-- Alasan, akun, dan waktu pencatatan ada di baris itu sendiri, yang tidak bisa diubah atau
-- dihapus dari aplikasi. Batas 3 hari sama dengan LATE_ENTRY_DAYS di src/utils/late-entry.ts.
--
-- Peserta sesi susulan tetap anggota kelas aktif saat sesi dibuat, karena keanggotaan kelas
-- belum menyimpan tanggal berlaku.
alter table public.attendance_sessions
  add column late_reason text not null default '' check (char_length(late_reason) <= 300);
alter table public.teaching_journals
  add column late_reason text not null default '' check (char_length(late_reason) <= 300);
grant insert (late_reason) on public.attendance_sessions to authenticated;
grant insert (late_reason) on public.teaching_journals to authenticated;

comment on column public.attendance_sessions.late_reason is 'Alasan susulan; kosong bila sesi dibuat pada harinya.';
comment on column public.teaching_journals.late_reason is 'Alasan susulan; kosong bila jurnal dicatat pada harinya.';

create or replace function school_private.guard_attendance_session() returns trigger
language plpgsql security definer set search_path='' as $$
declare first_day date; last_day date; today_local date := (now() at time zone 'Asia/Makassar')::date;
begin
  if (select auth.uid()) is null or new.created_by is distinct from (select auth.uid())
    or not school_private.can_manage_attendance(new.class_id) then
    raise exception 'Attendance requires an assigned teacher' using errcode='42501';
  end if;
  select y.starts_on,y.ends_on into first_day,last_day from public.school_classes c
    join public.academic_years y on y.id=c.academic_year_id where c.id=new.class_id for share of c;
  if new.held_on not between today_local-3 and today_local or new.held_on not between first_day and last_day then
    raise exception 'Attendance sessions must be within the last three days and the class academic year' using errcode='23514';
  end if;
  new.late_reason := case when new.held_on=today_local then '' else btrim(coalesce(new.late_reason,'')) end;
  if new.held_on<today_local and (char_length(new.late_reason)<5 or new.late_reason !~ '[^[:space:]]') then
    raise exception 'A late entry requires a reason' using errcode='23514';
  end if;
  return new;
end;
$$;

create or replace function school_private.guard_teaching_journal() returns trigger
language plpgsql set search_path='' as $$
declare first_day date; last_day date; today_local date := (now() at time zone 'Asia/Makassar')::date;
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
  if first_day is null or new.held_on not between today_local-3 and today_local or new.held_on not between first_day and last_day then
    raise exception 'Journals must be within the last three days and the class academic year' using errcode='23514';
  end if;
  new.late_reason := case when new.held_on=today_local then '' else btrim(coalesce(new.late_reason,'')) end;
  if new.held_on<today_local and (char_length(new.late_reason)<5 or new.late_reason !~ '[^[:space:]]') then
    raise exception 'A late entry requires a reason' using errcode='23514';
  end if;
  return new;
end;
$$;

commit;
