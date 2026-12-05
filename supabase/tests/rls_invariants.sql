-- Invarian keamanan RLS untuk seluruh skema. Hanya membaca katalog, tidak
-- mengubah data. Gagal bila migrasi baru melonggarkan salah satu aturan dasar:
-- tabel tanpa RLS, akses anon, policy terbuka, UPDATE tanpa WITH CHECK,
-- otorisasi dari user_metadata, fungsi SECURITY DEFINER yang tidak aman,
-- view yang melewati RLS, hapus langsung, atau bucket publik.
begin;

do $$
declare
  violations text;
begin
  select string_agg(v, E'\n' order by v) into violations from (
    -- 1. Setiap tabel di skema yang diekspos wajib RLS.
    select 'RLS mati: public.' || c.relname
    from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relkind in ('r', 'p') and not c.relrowsecurity

    -- 2. Peran anon tidak boleh punya hak tabel/kolom apa pun di public.
    union all
    select distinct 'Hak anon pada public.' || table_name
    from information_schema.column_privileges
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')

    -- 3. Tidak ada hapus langsung atau TRUNCATE dari klien;
    --    penghapusan lewat alur deletion_requests.
    union all
    select 'Hak ' || privilege_type || ' untuk ' || grantee || ' pada public.' || table_name
    from information_schema.role_table_grants
    where table_schema = 'public'
      and grantee in ('anon', 'authenticated', 'PUBLIC')
      and privilege_type in ('DELETE', 'TRUNCATE')

    -- 4. Policy hanya untuk authenticated, bukan public/anon.
    union all
    select 'Policy untuk ' || array_to_string(roles, ',') || ': '
      || schemaname || '.' || tablename || '.' || policyname
    from pg_policies
    where schemaname in ('public', 'storage')
      and (roles && array['public', 'anon']::name[])

    -- 5. Policy tidak boleh tanpa syarat.
    union all
    select 'Policy tanpa syarat: ' || schemaname || '.' || tablename || '.' || policyname
    from pg_policies
    where schemaname in ('public', 'storage')
      and (btrim(coalesce(qual, '')) = 'true' or btrim(coalesce(with_check, '')) = 'true')

    -- 6. UPDATE wajib WITH CHECK eksplisit (cegah memindahkan baris ke pemilik lain).
    union all
    select 'UPDATE tanpa WITH CHECK: ' || schemaname || '.' || tablename || '.' || policyname
    from pg_policies
    where schemaname in ('public', 'storage')
      and cmd in ('UPDATE', 'ALL') and with_check is null

    -- 7. user_metadata bisa diubah pengguna; auth.role() sudah usang.
    union all
    select 'Otorisasi tidak aman: ' || schemaname || '.' || tablename || '.' || policyname
    from pg_policies
    where schemaname in ('public', 'storage')
      and coalesce(qual, '') || coalesce(with_check, '') ~* 'user_metadata|auth\.role\(\)'

    -- 8. SECURITY DEFINER wajib search_path tetap dan tidak boleh dipanggil anon.
    union all
    select 'SECURITY DEFINER tanpa search_path: ' || n.nspname || '.' || p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef and n.nspname in ('public', 'school_private')
      and not coalesce(p.proconfig::text ~ 'search_path=', false)
    union all
    select 'SECURITY DEFINER bisa dipanggil anon: ' || n.nspname || '.' || p.proname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where p.prosecdef and n.nspname in ('public', 'school_private')
      and has_function_privilege('anon', p.oid, 'execute')

    -- 9. RPC SECURITY DEFINER di public wajib memeriksa pemanggil di badannya.
    union all
    select 'RPC SECURITY DEFINER tanpa pemeriksaan pemanggil: public.' || p.proname
    from pg_proc p
    where p.prosecdef and p.pronamespace = 'public'::regnamespace
      and has_function_privilege('authenticated', p.oid, 'execute')
      and p.prosrc !~ 'auth\.uid\(\)|school_private\.(require_|can_)'

    -- 10. View di public tidak boleh melewati RLS.
    union all
    select 'View tanpa security_invoker: public.' || c.relname
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
      and not coalesce(c.reloptions::text ~* 'security_invoker=(on|true)', false)

    -- 11. Semua bucket Storage privat.
    union all
    select 'Bucket publik: ' || id from storage.buckets where public
  ) found(v);

  if violations is not null then
    raise exception E'Pelanggaran invarian RLS:\n%', violations;
  end if;
end;
$$;

rollback;
