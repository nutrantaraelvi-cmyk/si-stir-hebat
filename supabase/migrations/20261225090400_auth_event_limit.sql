begin;

-- Setiap akun yang masuk, termasuk pendaftar yang belum diverifikasi, dapat memanggil
-- record_auth_event tanpa batas. Satu akun cukup untuk menimbun log audit sampai kejadian
-- penting tidak terlihat dan kuota database habis. Kejadian di atas 100 per jam per akun
-- sekarang diabaikan tanpa galat, karena klien tidak menunggu hasilnya (best effort).
-- Pencabutan sesi oleh administrator (sessions_revoked) selalu tercatat dan tidak ikut dihitung.
create or replace function public.record_auth_event(event text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not exists (select 1 from public.profiles p where p.id = (select auth.uid())) then
    raise exception 'Sesi tidak valid' using errcode = '42501';
  end if;
  if event is null or event not in ('login', 'logout', 'logout_all') then
    raise exception 'Jenis kejadian tidak valid' using errcode = '22023';
  end if;
  if (select count(*) from public.security_audit_events e
      where e.actor_id = (select auth.uid()) and e.action in ('login', 'logout', 'logout_all')
        and e.created_at > now() - interval '1 hour') >= 100 then
    return;
  end if;
  insert into public.security_audit_events (actor_id, action) values ((select auth.uid()), event);
end;
$$;

-- Dipakai hitungan di atas, sekaligus menggantikan indeks satu kolom untuk foreign key-nya.
create index security_audit_events_actor_created_idx on public.security_audit_events (actor_id, created_at desc);
drop index public.security_audit_events_actor_id_fk_idx;

commit;
