begin;

-- Daftar penerima berisi satu baris per mapel, padahal label pilihannya hanya "murid dan
-- wali". Guru kelas dengan 8 mapel dan 28 murid mendapat 224 baris, dan 25 baris pertama
-- hanya memuat 4 wali. Sekarang satu baris per guru, kelas, murid, dan wali. Pesan baru
-- memakai penugasan tertua di kelas itu, sehingga guru dan wali mendapat penugasan yang
-- sama. assignment_ids memuat semua penugasan aktifnya: pesan lama bisa memakai mapel mana
-- pun, dan namanya pada riwayat dicari lewat kolom itu.
-- Saringan auth.uid() di awal hanya mempercepat: hak akses tetap ditentukan can_communicate.
-- Kolom baru mengubah tipe hasil, jadi kedua fungsi dibuat ulang beserta hak aksesnya.
drop function public.communication_recipients(integer);
drop function school_private.communication_recipients(integer);

create function school_private.communication_recipients(page_number integer)
returns table (assignment_id uuid, student_id uuid, parent_profile_id uuid, teacher_name text, student_name text, parent_name text, assignment_ids uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if page_number is null or page_number < 0 or page_number > 10000 then
    raise exception 'Invalid page' using errcode = '22023';
  end if;
  return query
    select (array_agg(a.id order by a.created_at, a.id))[1], s.id, parent.id, t.name, s.name, parent.full_name, array_agg(distinct a.id)
    from public.teacher_assignments a
    join public.teachers t on t.id = a.teacher_id
    join public.class_enrollments e on e.class_id = a.class_id
    join public.students s on s.id = e.student_id
    join public.parent_student_relationships link on link.student_id = s.id
    join public.profiles parent on parent.id = link.parent_profile_id
    where (t.profile_id = (select auth.uid()) or parent.id = (select auth.uid()))
      and school_private.can_communicate(a.id, s.id, parent.id)
    group by s.id, t.id, a.class_id, parent.id
    order by s.name, s.id, t.name, t.id, a.class_id, parent.id
    limit 26 offset page_number * 25;
end;
$$;

create function public.communication_recipients(page_number integer default 0)
returns table (assignment_id uuid, student_id uuid, parent_profile_id uuid, teacher_name text, student_name text, parent_name text, assignment_ids uuid[])
language sql stable security invoker set search_path = '' as $$
  select * from school_private.communication_recipients(page_number);
$$;

revoke all on function school_private.communication_recipients(integer), public.communication_recipients(integer) from public, anon, authenticated;
grant execute on function school_private.communication_recipients(integer), public.communication_recipients(integer) to authenticated;

commit;
