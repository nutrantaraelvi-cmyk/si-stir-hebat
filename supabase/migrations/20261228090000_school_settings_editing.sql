begin;

-- Layar Kalender sekolah dan Pengaturan sekolah.
--
-- Migration 20261121090000 hanya memberi administrator hak menambah pada tiga
-- tabel di bawah, sehingga salah ketik tidak dapat diperbaiki. Hak baca dan hak
-- peran lain tidak berubah. Kode status tetap tidak dapat diubah.

grant update (event_date, end_date, kind, title, description) on public.school_calendar_events to authenticated;
create policy school_calendar_events_admin_update on public.school_calendar_events for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'));

grant update (label, is_active) on public.teacher_attendance_status_types to authenticated;
create policy teacher_attendance_status_admin_update on public.teacher_attendance_status_types for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'));

grant update (name, category, is_active) on public.teacher_document_types to authenticated;
create policy teacher_document_types_admin_update on public.teacher_document_types for update to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'))
  with check (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'));

-- Klien tidak punya hak DELETE pada tabel mana pun (supabase/tests/rls_invariants.sql),
-- jadi penghapusan agenda lewat fungsi yang memeriksa pemanggilnya.
create function public.delete_school_calendar_event(target_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform school_private.require_administrator();
  delete from public.school_calendar_events e where e.id = target_id;
  if not found then
    raise exception 'Agenda tidak ditemukan atau sudah dihapus' using errcode = '40001';
  end if;
end;
$$;
revoke all on function public.delete_school_calendar_event(uuid) from public, anon, authenticated;
grant execute on function public.delete_school_calendar_event(uuid) to authenticated;
comment on function public.delete_school_calendar_event(uuid) is
  'Menghapus satu agenda kalender sekolah. Hanya administrator.';

commit;
