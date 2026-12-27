begin;

-- Dokumen sekolah: hak tulis guru yang tidak pernah berfungsi, dan berkas
-- tersimpan yang masih bisa diubah tanpa persetujuan ulang.
--
-- 1. Klien membuat id dokumen sendiri karena folder berkas harus sama dengan id
--    (constraint school_documents_file_folder_matches_id), tetapi hak INSERT kolom
--    id tidak pernah diberikan. Setiap unggahan ditolak 42501.
-- 2. Policy SELECT mencari baris lewat can_read_school_document(id). Fungsi STABLE
--    itu belum melihat baris yang sedang dibuat, sehingga INSERT ... RETURNING juga
--    ditolak. Syaratnya tidak berubah, hanya dibaca dari kolom baris itu sendiri.
-- 3. Administrator dapat mengganti berkas dan catatan tinjauan dokumen yang sudah
--    diajukan, disetujui, atau diarsipkan. Keputusan pemilik 21 November 2026:
--    administrator mengelola metadata dan kategori tanpa hak persetujuan.
-- 4. Lewat Storage, berkas versi yang tercatat dapat dihapus atau ditimpa, sehingga
--    riwayat versi menunjuk berkas yang hilang atau isinya berbeda.
-- 5. Dokumen dapat diajukan dan disetujui walau berkasnya tidak pernah terunggah. Guru
--    juga dapat membuang dokumen seperti itu setelah dikembalikan, dan keputusan
--    kepala sekolah ikut terhapus.

-- Karena unggahan guru kini berfungsi, akunnya harus masih guru aktif, sama seperti
-- absensi dan pembuangan draf. Membaca dokumen sendiri tidak dibatasi.
create function school_private.can_author_school_documents() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and (
      p.role = 'administrator'
      or (p.role = 'teacher' and exists (select 1 from public.teachers t where t.profile_id = p.id and t.is_active))
    )
  );
$$;
revoke all on function school_private.can_author_school_documents() from public, anon, authenticated;
grant execute on function school_private.can_author_school_documents() to authenticated;
comment on function school_private.can_author_school_documents() is
  'true bila pemanggil administrator, atau guru yang akunnya terhubung ke data guru aktif.';

grant insert (id) on public.school_documents to authenticated;

alter policy school_documents_insert on public.school_documents
  with check (owner_profile_id = (select auth.uid()) and (select school_private.can_author_school_documents()));

create or replace function school_private.can_write_school_document(target_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select school_private.can_author_school_documents() and exists (
    select 1 from public.school_documents d
    join public.profiles p on p.id = (select auth.uid())
    where d.id = target_id and (
      p.role = 'administrator'
      or (d.owner_profile_id = p.id and d.status in ('draft','needs_revision'))
    )
  );
$$;

drop policy school_documents_read on public.school_documents;
create policy school_documents_read on public.school_documents for select to authenticated
  using (
    (select p.role from public.profiles p where p.id = (select auth.uid())) in ('administrator','principal')
    or (
      owner_profile_id = (select auth.uid())
      and (select p.role from public.profiles p where p.id = (select auth.uid())) = 'teacher'
    )
  );

create or replace function school_private.guard_school_document_update() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare actor_role text;
begin
  select p.role into actor_role from public.profiles p where p.id=(select auth.uid());
  if actor_role='teacher' and old.owner_profile_id=(select auth.uid())
     and old.status in ('draft','needs_revision') and new.status in (old.status,'submitted')
     and new.review_note=old.review_note then
    null;
  elsif actor_role='principal' and (new.owner_profile_id,new.category,new.title,new.description,new.file_path,new.mime_type,new.file_size)
      is not distinct from (old.owner_profile_id,old.category,old.title,old.description,old.file_path,old.mime_type,old.file_size)
      and ((old.status='submitted' and new.status in ('approved','needs_revision') and (new.status='approved' or char_length(btrim(new.review_note))>=5))
        or (old.status='approved' and new.status='archived' and new.review_note=old.review_note)) then
    new.review_note:=btrim(new.review_note);
  elsif actor_role='administrator' and new.status=old.status and new.review_note=old.review_note
      and (old.status in ('draft','needs_revision')
        or (new.file_path,new.mime_type,new.file_size)
          is not distinct from (old.file_path,old.mime_type,old.file_size)) then
    null;
  else
    raise exception 'School document transition is not permitted' using errcode='42501';
  end if;
  if new.status='submitted' and old.status<>'submitted' and not exists (
      select 1 from storage.objects o where o.bucket_id='school-documents' and o.name=new.file_path) then
    raise exception 'Document file has not been uploaded' using errcode='55000';
  end if;
  new.revision:=old.revision+1;
  new.updated_at:=now();
  return new;
end;
$$;

-- Unggahan baru hanya selama isi dokumen masih boleh berubah, untuk peran mana pun.
create or replace function school_private.can_write_school_document_path(object_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if split_part(object_name, '/', 1) !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  return school_private.can_author_school_documents() and exists (
    select 1 from public.school_documents d
    join public.profiles p on p.id = (select auth.uid())
    where d.id = split_part(object_name, '/', 1)::uuid
      and d.status in ('draft','needs_revision')
      and (p.role = 'administrator' or d.owner_profile_id = p.id)
  );
end;
$$;

-- Hanya unggahan gagal yang boleh dibersihkan. Berkas yang tercatat sebagai versi
-- adalah riwayat. SECURITY DEFINER agar RLS document_versions tidak menyembunyikan
-- catatan versi dan membuat berkasnya tampak belum tercatat.
create function school_private.can_discard_school_document_file(object_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select school_private.can_write_school_document_path(object_name)
    and not exists (select 1 from public.document_versions v where v.file_path = object_name);
$$;
revoke all on function school_private.can_discard_school_document_file(text) from public, anon, authenticated;
grant execute on function school_private.can_discard_school_document_file(text) to authenticated;
comment on function school_private.can_discard_school_document_file(text) is
  'true bila berkas di bucket school-documents belum tercatat sebagai versi dan pemanggil masih boleh mengubah dokumennya. Dipakai policy hapus Storage.';

drop policy school_documents_storage_delete on storage.objects;
create policy school_documents_storage_delete on storage.objects for delete to authenticated using (
  bucket_id = 'school-documents' and school_private.can_discard_school_document_file(name)
);

-- Aplikasi selalu mengunggah ke nama baru (upsert: false), jadi tidak ada alur sah
-- yang menimpa atau memindahkan berkas.
drop policy school_documents_storage_update on storage.objects;

-- Token dari createSignedUploadUrl berlaku 2 jam dan dipakai tanpa pemeriksaan izin lagi.
-- Token dengan upsert yang dibuat saat berkasnya belum ada bisa menimpa berkas itu setelah
-- disetujui: Storage menguji izin dengan INSERT ... ON CONFLICT DO UPDATE, dan policy UPDATE
-- baru diperiksa bila barisnya sudah ada. Aplikasi tidak memakai token unggah, jadi
-- pembuatannya ditolak di semua bucket. Unggahan biasa diperiksa lagi saat selesai.
create policy zz_no_signed_upload_tokens on storage.objects as restrictive for insert to authenticated
  with check (coalesce(current_setting('storage.operation', true), '')
    not in ('storage.object.sign_upload_url', 'object.sign_upload_url'));

-- Hanya draf yang belum pernah diajukan. Dokumen yang sudah ditinjau menyimpan keputusan.
create or replace function public.discard_unuploaded_school_document_draft(target_id uuid, expected_revision integer)
returns void
language plpgsql security definer set search_path='' as $$
declare draft public.school_documents;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if not school_private.can_write_school_document(target_id) then
    raise exception 'Document owner permission required' using errcode='42501';
  end if;
  select * into draft from public.school_documents d
    where d.id=target_id and d.owner_profile_id=(select auth.uid())
      and d.status='draft' and d.revision=expected_revision
    for update;
  if draft.id is null then raise exception 'Draft not found or revision changed' using errcode='40001'; end if;
  if exists(select 1 from storage.objects o where o.bucket_id='school-documents' and split_part(o.name,'/',1)=draft.id::text) then
    raise exception 'Uploaded object exists; draft cannot be discarded' using errcode='55000';
  end if;
  delete from public.school_documents d where d.id=draft.id;
end;
$$;

commit;
