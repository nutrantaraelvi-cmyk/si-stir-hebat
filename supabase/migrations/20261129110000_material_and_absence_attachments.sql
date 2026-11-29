begin;

-- Lampiran materi kelas dan laporan ketidakhadiran wali (bucket privat).
--
-- Nama objek: <id sumber>/<uuid>-<nama aman>, sama dengan bukti supervisi.
-- Baca: siapa pun yang boleh membaca baris sumbernya. Kebijakan storage memakai
-- SELECT biasa ke tabel sumber, jadi RLS tabel itu ikut berlaku.
-- Tulis/hapus: materi -> guru penulis selama materi masih draft dan penugasan
-- aktif; laporan -> wali pengirim selama laporan masih 'submitted'.
-- Batas: 10 MB; PDF, JPEG, PNG (laporan) ditambah dokumen Office (materi).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('class-material-files', 'class-material-files', false, 10485760, array[
    'application/pdf','image/jpeg','image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']),
  ('absence-report-files', 'absence-report-files', false, 5242880, array[
    'application/pdf','image/jpeg','image/png']);

create function school_private.attachment_owner_id(object_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when object_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-[A-Za-z0-9_.-]{1,100}$'
    then split_part(object_name, '/', 1)::uuid end;
$$;

create function school_private.can_write_material_file(object_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from public.class_materials m
    where m.id = school_private.attachment_owner_id(object_name)
      and m.status = 'draft' and m.author_id = (select auth.uid())
      and school_private.can_write_journal(m.assignment_id)
    for share of m;
  return found;
end;
$$;

create function school_private.can_write_absence_file(object_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform 1 from public.guardian_absence_reports r
    join public.profiles p on p.id = r.parent_profile_id and p.role = 'parent'
    where r.id = school_private.attachment_owner_id(object_name)
      and r.status = 'submitted' and r.parent_profile_id = (select auth.uid())
      and school_private.can_submit_guardian_absence(r.student_id)
    for share of r;
  return found;
end;
$$;

revoke all on function school_private.attachment_owner_id(text),
  school_private.can_write_material_file(text), school_private.can_write_absence_file(text)
  from public, anon, authenticated;
grant execute on function school_private.attachment_owner_id(text),
  school_private.can_write_material_file(text), school_private.can_write_absence_file(text)
  to authenticated;

create policy class_material_files_read on storage.objects for select to authenticated using (
  bucket_id = 'class-material-files'
  and exists (select 1 from public.class_materials m where m.id = school_private.attachment_owner_id(storage.objects.name))
);
create policy class_material_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'class-material-files' and school_private.can_write_material_file(name)
);
create policy class_material_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'class-material-files' and school_private.can_write_material_file(name)
);

create policy absence_report_files_read on storage.objects for select to authenticated using (
  bucket_id = 'absence-report-files'
  and exists (select 1 from public.guardian_absence_reports r where r.id = school_private.attachment_owner_id(storage.objects.name))
);
create policy absence_report_files_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'absence-report-files' and school_private.can_write_absence_file(name)
);
create policy absence_report_files_delete on storage.objects for delete to authenticated using (
  bucket_id = 'absence-report-files' and school_private.can_write_absence_file(name)
);

commit;
