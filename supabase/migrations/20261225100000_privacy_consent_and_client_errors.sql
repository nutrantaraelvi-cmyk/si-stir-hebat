-- Persetujuan privasi saat mendaftar dan pelaporan galat dari browser.
-- * profiles.privacy_consent_version/_at: diisi trigger pendaftaran dari metadata
--   Auth. Waktu memakai jam server, bukan nilai dari klien. Akun tidak dapat
--   mengubahnya (grant UPDATE profiles tetap hanya full_name).
-- * client_errors: galat aplikasi dari browser. Hanya masuk lewat
--   report_client_error() untuk akun yang login, dengan batas panjang dan batas 20
--   laporan per akun per 10 menit. Hanya administrator yang membaca, dan hanya
--   laporan 30 hari terakhir. Laporan yang lebih lama dihapus saat laporan baru
--   masuk (log aplikasi, DRAFT_RETENSI_DATA_ANAK.md bagian 4). Klien menyamarkan
--   email, token, dan deret angka panjang sebelum mengirim; IP dan user agent
--   tidak disimpan.
begin;

alter table public.profiles
  add column privacy_consent_version text check (privacy_consent_version ~ '^\d{4}-\d{2}-\d{2}$'),
  add column privacy_consent_at timestamptz,
  add constraint profiles_privacy_consent_pair check ((privacy_consent_version is null) = (privacy_consent_at is null));

comment on column public.profiles.privacy_consent_version is 'Versi (tanggal) Kebijakan Privasi dan Syarat Penggunaan yang disetujui saat mendaftar; null bila akun dibuat sebelum persetujuan dicatat.';
comment on column public.profiles.privacy_consent_at is 'Waktu server saat persetujuan privasi dicatat oleh trigger pendaftaran.';

create or replace function public.create_school_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  submitted_name text;
  submitted_role text;
  submitted_consent text;
begin
  submitted_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  submitted_role := new.raw_user_meta_data ->> 'requested_role';
  if submitted_role is null or submitted_role not in ('principal','teacher','student','parent') then
    submitted_role := null;
  end if;
  submitted_consent := new.raw_user_meta_data ->> 'privacy_consent_version';
  if submitted_consent is null or submitted_consent !~ '^\d{4}-\d{2}-\d{2}$' then
    submitted_consent := null;
  end if;
  insert into public.profiles (id, full_name, role, requested_role, privacy_consent_version, privacy_consent_at)
  values (new.id, submitted_name, 'pending', submitted_role, submitted_consent,
    case when submitted_consent is null then null else now() end);
  return new;
end;
$$;
revoke all on function public.create_school_profile() from public, anon, authenticated;

create table public.client_errors (
  id bigint generated always as identity primary key,
  reporter_id uuid references public.profiles(id) on delete set null,
  message text not null check (char_length(message) between 1 and 500),
  stack text check (char_length(stack) <= 4000),
  path text check (char_length(path) <= 200),
  source text not null check (source in ('boundary', 'window', 'promise')),
  created_at timestamptz not null default now()
);
create index client_errors_created_idx on public.client_errors (created_at desc, id desc);
create index client_errors_reporter_id_fk_idx on public.client_errors (reporter_id, created_at desc);

comment on table public.client_errors is 'Galat aplikasi dari browser untuk pemantauan; teks sudah disamarkan klien, terbaca 30 hari, hanya oleh administrator.';
comment on column public.client_errors.id is 'Nomor urut laporan.';
comment on column public.client_errors.reporter_id is 'Akun yang sedang login saat galat terjadi; null bila akun sudah dihapus.';
comment on column public.client_errors.message is 'Pesan galat tersamar, maksimal 500 karakter.';
comment on column public.client_errors.stack is 'Jejak tumpukan tersamar, maksimal 4000 karakter.';
comment on column public.client_errors.path is 'Path halaman tanpa query, hash, atau ID.';
comment on column public.client_errors.source is 'Asal galat: boundary (render React), window (galat skrip), promise (promise tanpa penanganan).';
comment on column public.client_errors.created_at is 'Waktu server saat laporan diterima.';

alter table public.client_errors enable row level security;
revoke all on public.client_errors from public, anon, authenticated;
grant select on public.client_errors to authenticated;
create policy client_errors_admin_read on public.client_errors for select to authenticated
  using (created_at > now() - interval '30 days'
    and exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'));
-- Tabel baru wajib memasang policy 2FA sendiri (lihat 20261224090000).
create policy zz_require_mfa_when_enrolled on public.client_errors as restrictive for all to authenticated
  using ((select school_private.session_meets_mfa())) with check ((select school_private.session_meets_mfa()));

create function public.report_client_error(message text, stack text, path text, source text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  reporter uuid := (select auth.uid());
begin
  if reporter is null or not exists (select 1 from public.profiles p where p.id = reporter) then
    raise exception 'Sesi tidak valid' using errcode = '42501';
  end if;
  if source is null or source not in ('boundary', 'window', 'promise') then
    raise exception 'Asal galat tidak valid' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(message, '')), '') is null then
    raise exception 'Pesan galat kosong' using errcode = '22023';
  end if;
  -- Laporan berlebih diabaikan tanpa galat agar klien tidak terus mencoba.
  if (select count(*) from public.client_errors e
      where e.reporter_id = reporter and e.created_at > now() - interval '10 minutes') >= 20 then
    return;
  end if;
  delete from public.client_errors e where e.created_at < now() - interval '30 days';
  insert into public.client_errors (reporter_id, message, stack, path, source)
  values (reporter, left(message, 500), left(stack, 4000), left(path, 200), source);
end;
$$;
revoke all on function public.report_client_error(text, text, text, text) from public, anon;
grant execute on function public.report_client_error(text, text, text, text) to authenticated;
comment on function public.report_client_error(text, text, text, text) is 'Mencatat galat browser untuk akun yang login, dengan batas laju dan retensi 30 hari.';

commit;
