begin;

-- Verifikasi dua langkah (TOTP) ditegakkan di database, bukan hanya di layar.
--
-- Sebelumnya TwoFactorGate hanya menahan tampilan. Siapa pun yang tahu kata sandi
-- akun ber-2FA mendapat JWT aal1 dan dapat memanggil PostgREST langsung.
-- Aturannya sekarang: akun yang punya faktor MFA terverifikasi wajib memakai sesi
-- aal2. Akun tanpa faktor tidak berubah (aal1 cukup).
--
-- Dua lapisan:
--   1. Pre-request PostgREST (school_gate.check_request) menolak setiap permintaan
--      Data API dengan 42501, termasuk RPC SECURITY DEFINER yang melewati RLS.
--      Satu-satunya pengecualian: rpc/record_auth_event, agar audit login tetap
--      tercatat sebelum kode TOTP dimasukkan.
--   2. Policy restrictive di semua tabel public dan storage.objects. Storage tidak
--      melewati PostgREST, dan policy ini tetap menjaga tabel bila konfigurasi
--      pre-request hilang.
--
-- Status sesi dibaca dari klaim aal di JWT; status faktor dibaca dari
-- auth.mfa_factors lewat fungsi definer (authenticated tidak boleh membacanya).

create function school_private.session_meets_mfa() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
    or (select auth.uid()) is null
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;
revoke all on function school_private.session_meets_mfa() from public, anon, authenticated;
grant execute on function school_private.session_meets_mfa() to authenticated;
comment on function school_private.session_meets_mfa() is
  'true bila sesi aal2, atau akun belum punya faktor MFA terverifikasi. Dipakai policy restrictive dan pre-request.';

-- Skema terpisah: pre-request juga dijalankan untuk anon, dan anon tidak boleh
-- mendapat usage pada school_private.
create schema school_gate;
revoke all on schema school_gate from public;
grant usage on schema school_gate to anon, authenticated;

create function school_gate.check_request() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if current_setting('request.path', true) in ('/rpc/record_auth_event', 'rpc/record_auth_event') then
    return;
  end if;
  if not school_private.session_meets_mfa() then
    raise exception 'mfa_required'
      using errcode = '42501',
            hint = 'Masukkan kode verifikasi dua langkah untuk melanjutkan.';
  end if;
end;
$$;
revoke all on function school_gate.check_request() from public, anon, authenticated;
grant execute on function school_gate.check_request() to anon, authenticated;
comment on function school_gate.check_request() is
  'Pre-request PostgREST: menolak semua permintaan Data API dari akun ber-MFA yang sesinya belum aal2.';

-- Policy restrictive di semua tabel public yang ber-RLS dan storage.objects.
-- Nama objek berasal dari katalog, bukan dari input pengguna.
do $$
declare
  target record;
begin
  for target in
    select schemaname, tablename from pg_tables
    where (schemaname = 'public' and rowsecurity) or (schemaname = 'storage' and tablename = 'objects')
  loop
    execute format(
      'create policy zz_require_mfa_when_enrolled on %I.%I as restrictive for all to authenticated '
      'using ((select school_private.session_meets_mfa())) with check ((select school_private.session_meets_mfa()))',
      target.schemaname, target.tablename);
  end loop;
end;
$$;

-- Daftarkan pre-request. Berhenti bila proyek sudah memakai pre-request lain,
-- agar fungsi itu tidak tertimpa diam-diam.
do $$
declare
  existing text;
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    raise notice 'Role authenticator tidak ada; pre-request tidak didaftarkan.';
    return;
  end if;
  select substring(cfg from '^pgrst\.db_pre_request=(.*)$') into existing
  from pg_db_role_setting s, unnest(s.setconfig) cfg
  where s.setrole = 'authenticator'::regrole and cfg like 'pgrst.db_pre_request=%'
  limit 1;
  if existing is not null and existing <> 'school_gate.check_request' then
    raise exception 'authenticator sudah memakai pre-request %; gabungkan secara manual', existing;
  end if;
  alter role authenticator set pgrst.db_pre_request to 'school_gate.check_request';
end;
$$;

notify pgrst, 'reload config';

commit;
