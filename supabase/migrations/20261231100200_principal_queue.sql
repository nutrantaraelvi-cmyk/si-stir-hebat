begin;

-- Meja keputusan kepala sekolah (celah F2, ALUR_KEPALA_SEKOLAH 6.3): jumlah yang menunggu dan
-- sejak kapan, tanpa nama. Dijalankan dengan hak pemanggil, jadi cakupannya sama dengan RLS.
-- Modul dan dokumen memakai waktu pengajuan dari riwayat: updated_at bergeser saat administrator
-- merapikan metadata dokumen yang sedang menunggu.
create function public.principal_queue() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if not exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'principal') then
    raise exception 'Principal required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'queue', jsonb_build_object(
      'teaching_modules', (
        select jsonb_build_object('pending', count(*), 'oldest_at', min(coalesce(sent.at, m.updated_at)))
        from public.teaching_modules m
        cross join lateral (
          select max(e.created_at) as at from public.teaching_module_events e
          where e.module_id = m.id and e.status = 'submitted'
        ) sent
        where m.status = 'submitted'
      ),
      'school_documents', (
        select jsonb_build_object('pending', count(*), 'oldest_at', min(coalesce(sent.at, d.updated_at)))
        from public.school_documents d
        cross join lateral (
          select max(e.created_at) as at from public.school_document_events e
          where e.document_id = d.id and e.to_status = 'submitted' and e.from_status is distinct from 'submitted'
        ) sent
        where d.status = 'submitted'
      ),
      'teacher_attendance_corrections', (
        select jsonb_build_object('pending', count(*), 'oldest_at', min(c.created_at))
        from public.teacher_attendance_corrections c where c.status = 'pending'
      ),
      'deletion_requests', (
        select jsonb_build_object('pending', count(*), 'oldest_at', min(r.created_at))
        from public.deletion_requests r where r.status = 'pending'
      )
    ),
    'supervision', (
      select jsonb_build_object(
        'stages', jsonb_build_object(
          '1', count(*) filter (where s.stage = 1),
          '2', count(*) filter (where s.stage = 2),
          '3', count(*) filter (where s.stage = 3),
          '4', count(*) filter (where s.stage = 4)
        ),
        'follow_up_overdue', count(*) filter (where s.stage = 4 and s.follow_up_status <> 'complete' and s.target_on < today)
      )
      from public.academic_supervisions s where s.published_at is null
    )
  );
end;
$$;

comment on function public.principal_queue() is 'Jumlah keputusan yang menunggu kepala sekolah beserta waktu tertuanya, dan supervisi yang belum terbit per tahap. Hanya kepala sekolah.';

revoke all on function public.principal_queue() from public, anon, authenticated;
grant execute on function public.principal_queue() to authenticated;

commit;
