begin;

-- Halaman Tautan akun tidak dapat membaca profil akun lain karena RLS profiles
-- hanya mengizinkan baris sendiri. Admin mencari akun lewat email persis
-- (tanpa pencarian sebagian) agar dialog konfirmasi menampilkan nama dan peran.
-- Validasi peran tetap ditegakkan oleh set_account_relationship (23514).
create function public.find_school_account(lookup_email text)
returns table(profile_id uuid, full_name text, email text, role text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(coalesce(lookup_email, '')));
begin
  perform school_private.require_administrator();

  if char_length(normalized) not between 3 and 254 or position('@' in normalized) = 0 then
    raise exception 'Invalid email' using errcode = '22023';
  end if;

  return query
  select p.id, p.full_name, u.email::text, p.role
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(u.email) = normalized
    and u.email_confirmed_at is not null
  limit 1;
end;
$$;

revoke all on function public.find_school_account(text) from public, anon, authenticated;
grant execute on function public.find_school_account(text) to authenticated;

comment on function public.find_school_account(text) is
  'Admin saja: cari satu akun berdasarkan email terverifikasi yang persis sama (nama, email, peran, ID) sebelum penautan ke registri.';

commit;
