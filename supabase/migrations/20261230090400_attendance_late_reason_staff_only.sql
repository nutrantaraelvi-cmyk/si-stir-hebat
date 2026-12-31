begin;

-- Murid boleh membaca sesi absensinya, dan hak SELECT berlaku untuk seluruh tabel. Karena itu
-- alasan susulan (20261230090200) ikut terbaca lewat Data API walau halaman murid tidak
-- menampilkannya. RLS menyaring baris, bukan kolom, jadi kolom itu ditutup dengan hak per kolom
-- untuk semua peran aplikasi dan dibaca staf lewat fungsi di bawah.
--
-- Akibatnya `select *` pada tabel ini ditolak 42501, dan kolom baru wajib diberi GRANT SELECT.
revoke select on public.attendance_sessions from authenticated;
grant select (id,class_id,held_on,created_by,created_at) on public.attendance_sessions to authenticated;

create function school_private.attendance_late_reason(target_session uuid) returns text
language sql stable security definer set search_path='' as $$
  select s.late_reason from public.attendance_sessions s
    join public.profiles p on p.id=(select auth.uid())
    where s.id=target_session
      and (p.role in ('administrator','principal') or school_private.can_manage_attendance(s.class_id));
$$;
revoke all on function school_private.attendance_late_reason(uuid) from public,anon,authenticated;
grant execute on function school_private.attendance_late_reason(uuid) to authenticated;

-- NULL berarti sesi tidak ada atau pemanggil tidak berhak; teks kosong berarti bukan susulan.
create function public.attendance_late_reason(target_session uuid) returns text
language sql stable security invoker set search_path='' as $$ select school_private.attendance_late_reason(target_session); $$;
revoke all on function public.attendance_late_reason(uuid) from public,anon,authenticated;
grant execute on function public.attendance_late_reason(uuid) to authenticated;

comment on column public.attendance_sessions.late_reason is 'Alasan susulan; kosong bila sesi dibuat pada harinya. Tidak terbaca langsung oleh peran aplikasi; staf memakai attendance_late_reason().';

commit;
