begin;

-- Verifikasi akun dua langkah:
--   1. Administrator mencocokkan identitas pendaftar dengan data sekolah untuk satu peran
--      (verify_school_account_identity).
--   2. Administrator mengaktifkan akun dengan peran yang sama (assign_school_role).
-- Pendaftar boleh menyebut peran yang diajukan, tetapi itu hanya keterangan untuk admin,
-- tidak pernah memberi akses. Admin mendapat notifikasi saat pendaftar memverifikasi email.

alter table public.profiles
  add column requested_role text check (requested_role in ('principal','teacher','student','parent'));

create or replace function public.create_school_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  submitted_name text;
  submitted_role text;
begin
  submitted_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  submitted_role := new.raw_user_meta_data ->> 'requested_role';
  if submitted_role is null or submitted_role not in ('principal','teacher','student','parent') then
    submitted_role := null;
  end if;
  insert into public.profiles (id, full_name, role, requested_role)
  values (new.id, submitted_name, 'pending', submitted_role);
  return new;
end;
$$;
revoke all on function public.create_school_profile() from public, anon, authenticated;

create table public.account_identity_verifications (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  verified_role text not null check (verified_role in ('principal','teacher','student','parent')),
  verified_by uuid not null references public.profiles(id) on delete restrict,
  verified_at timestamptz not null default now()
);
create index account_identity_verifications_verified_by_idx on public.account_identity_verifications(verified_by);

alter table public.account_identity_verifications enable row level security;
revoke all on table public.account_identity_verifications from public, anon, authenticated;
grant select on table public.account_identity_verifications to authenticated;
create policy account_identity_verifications_admin_read on public.account_identity_verifications
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator'));

create function school_private.require_administrator() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'administrator') then
    raise insufficient_privilege using message = 'Administrator role required';
  end if;
end;
$$;
revoke all on function school_private.require_administrator() from public, anon, authenticated;

-- Langkah 1.
create function public.verify_school_account_identity(target_profile_id uuid, verified_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform school_private.require_administrator();
  if verified_role is null or verified_role not in ('principal','teacher','student','parent') then
    raise check_violation using message = 'Role is not assignable';
  end if;
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = target_profile_id and p.role = 'pending' and u.email_confirmed_at is not null
  ) then
    raise no_data_found using message = 'Account is missing, unverified, or already assigned';
  end if;
  insert into public.account_identity_verifications (profile_id, verified_role, verified_by)
  values (target_profile_id, verified_role, (select auth.uid()))
  on conflict (profile_id) do update
    set verified_role = excluded.verified_role, verified_by = excluded.verified_by, verified_at = now();
end;
$$;

-- Membatalkan langkah 1 bila admin salah mencocokkan.
create function public.reset_school_account_verification(target_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform school_private.require_administrator();
  delete from public.account_identity_verifications v
  using public.profiles p
  where v.profile_id = target_profile_id and p.id = v.profile_id and p.role = 'pending';
end;
$$;

-- Langkah 2: hanya untuk akun yang identitasnya sudah dicocokkan untuk peran yang sama.
create or replace function public.assign_school_role(target_profile_id uuid, next_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer;
begin
  perform school_private.require_administrator();

  if next_role is null or next_role not in ('principal', 'teacher', 'student', 'parent') then
    raise check_violation using message = 'Role is not assignable';
  end if;

  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = target_profile_id and p.role = 'pending' and u.email_confirmed_at is not null
  ) then
    raise no_data_found using message = 'Account is missing, unverified, or already assigned';
  end if;

  if not exists (
    select 1 from public.account_identity_verifications v
    where v.profile_id = target_profile_id and v.verified_role = next_role
  ) then
    raise exception 'Identity must be verified for this role first' using errcode = '55000';
  end if;

  update public.profiles p set role = next_role
  where p.id = target_profile_id and p.role = 'pending';
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise no_data_found using message = 'Account is missing, unverified, or already assigned';
  end if;
  delete from public.account_identity_verifications v where v.profile_id = target_profile_id;

  insert into public.profile_role_changes (profile_id, changed_by, old_role, new_role)
  values (target_profile_id, (select auth.uid()), 'pending', next_role);

  perform school_private.emit_notification(target_profile_id, 'account', 'important',
    'Akun Anda sudah aktif', 'Administrator sekolah telah memverifikasi akun Anda. Layanan sesuai peran sudah dapat digunakan.',
    'account', target_profile_id, 'account:' || target_profile_id::text || ':activated');
end;
$$;

drop function public.list_pending_school_accounts();
create function public.list_pending_school_accounts()
returns table(profile_id uuid, full_name text, email text, created_at timestamptz,
  requested_role text, verified_role text, verified_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform school_private.require_administrator();

  return query
  select p.id, p.full_name, u.email::text, p.created_at, p.requested_role, v.verified_role, v.verified_at
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.account_identity_verifications v on v.profile_id = p.id
  where p.role = 'pending'
    and u.email_confirmed_at is not null
  order by p.created_at asc
  limit 200;
end;
$$;

-- Notifikasi admin: pendaftar baru yang emailnya sudah terverifikasi.
alter table public.notifications drop constraint notifications_category_check;
alter table public.notifications add constraint notifications_category_check
  check (category in ('announcement','absence_report','supervision','assessment','document','teaching_module','communication','learning','teacher_attendance','schedule','account','system'));
alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal','account'));

create function school_private.notify_account_registered() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid;
  role_label text;
begin
  if new.email_confirmed_at is null or (tg_op = 'UPDATE' and old.email_confirmed_at is not null) then
    return new;
  end if;
  select case p.requested_role
      when 'student' then 'murid' when 'parent' then 'orang tua/wali'
      when 'teacher' then 'guru' when 'principal' then 'kepala sekolah' end
    into role_label
    from public.profiles p where p.id = new.id and p.role = 'pending';
  if not found then return new; end if;
  for recipient in select p.id from public.profiles p where p.role = 'administrator' loop
    perform school_private.emit_notification(recipient, 'account', 'important', 'Pendaftar baru menunggu verifikasi',
      case when role_label is null then 'Ada akun baru yang menunggu verifikasi identitas dan penetapan peran.'
        else 'Ada akun baru yang mendaftar sebagai ' || role_label || ' dan menunggu verifikasi identitas.' end,
      'account', new.id, 'account:' || new.id::text || ':registered');
  end loop;
  return new;
end;
$$;

-- Nama trigger diurutkan setelah on_school_user_created agar profil sudah ada.
create trigger school_account_registered_notification
  after insert or update of email_confirmed_at on auth.users
  for each row execute function school_private.notify_account_registered();

revoke all on function school_private.notify_account_registered() from public, anon, authenticated;
revoke all on function public.list_pending_school_accounts(), public.assign_school_role(uuid, text),
  public.verify_school_account_identity(uuid, text), public.reset_school_account_verification(uuid)
  from public, anon, authenticated;
grant execute on function public.list_pending_school_accounts(), public.assign_school_role(uuid, text),
  public.verify_school_account_identity(uuid, text), public.reset_school_account_verification(uuid)
  to authenticated;

commit;
