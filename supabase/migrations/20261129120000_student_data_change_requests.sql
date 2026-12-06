begin;

-- Pengajuan perubahan data oleh murid (PRD 4 Siswa: "melihat profil pribadi dan
-- mengajukan perubahan data").
--
-- * Murid berakun aktif yang tertaut ke registri murid aktif mengajukan perubahan
--   untuk dirinya sendiri: nama, kelas, atau data lain. Satu pengajuan terbuka per
--   jenis data. Murid dapat membatalkan pengajuan yang masih terbuka.
-- * Administrator (pengelola registri menurut RBAC) meninjau. Persetujuan
--   perubahan nama langsung memperbarui public.students.name dalam transaksi yang
--   sama; kelas dan data lain diubah manual oleh administrator di Data Sekolah.
-- * Semua tulisan lewat RPC security definer; klien tidak punya hak insert/update.
-- * Setiap aksi dicatat di student_data_change_events dan tampil di audit_log.
-- * Notifikasi: pengajuan baru -> semua administrator; keputusan -> murid pengaju.
--   Isi notifikasi umum, tanpa nama atau nilai yang diajukan.

create table public.student_data_change_requests (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id),
  requester_profile_id uuid not null references public.profiles(id),
  field text not null check (field in ('name','class','other')),
  current_value text not null default '' check (char_length(current_value) <= 120),
  requested_value text not null check (char_length(btrim(requested_value)) between 1 and 300),
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  status text not null default 'submitted' check (status in ('submitted','approved','rejected','cancelled')),
  review_note text not null default '' check (char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index student_data_change_one_open_idx
  on public.student_data_change_requests(student_id, field) where status = 'submitted';
create index student_data_change_student_idx on public.student_data_change_requests(student_id, created_at desc);
create index student_data_change_queue_idx on public.student_data_change_requests(status, created_at);
create index student_data_change_requester_idx on public.student_data_change_requests(requester_profile_id);
create index student_data_change_reviewer_idx on public.student_data_change_requests(reviewed_by);

create table public.student_data_change_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.student_data_change_requests(id),
  action text not null check (action in ('submitted','approved','rejected','cancelled')),
  actor_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index student_data_change_events_request_idx on public.student_data_change_events(request_id);
create index student_data_change_events_actor_idx on public.student_data_change_events(actor_id);

alter table public.student_data_change_requests enable row level security;
alter table public.student_data_change_events enable row level security;
revoke all on public.student_data_change_requests, public.student_data_change_events from public, anon, authenticated;
grant select on public.student_data_change_requests, public.student_data_change_events to authenticated;

create policy student_data_change_read on public.student_data_change_requests for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and (
    p.role = 'administrator'
    or (p.role = 'student' and exists (select 1 from public.students s
      where s.id = student_data_change_requests.student_id and s.profile_id = p.id and s.is_active))
  ))
);
create policy student_data_change_events_read on public.student_data_change_events for select to authenticated using (
  exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal'))
);

create function public.submit_student_data_change(target_field text, requested text, reason text)
returns public.student_data_change_requests
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  own_student public.students;
  snapshot text := '';
  clean_value text := btrim(coalesce(requested, ''));
  clean_reason text := btrim(coalesce(reason, ''));
  result public.student_data_change_requests;
  recipient uuid;
begin
  select s.* into own_student from public.students s
    join public.profiles p on p.id = s.profile_id and p.role = 'student'
    where p.id = actor and s.is_active
    for share of s;
  if own_student.id is null then
    raise exception 'Active student account required' using errcode = '42501';
  end if;
  if target_field is null or target_field not in ('name','class','other')
     or char_length(clean_value) not between 1 and 300
     or char_length(clean_reason) not between 5 and 500
     or (target_field = 'name' and (char_length(clean_value) > 120 or clean_value !~ '[^[:space:]]')) then
    raise exception 'Invalid change request' using errcode = '22023';
  end if;

  if target_field = 'name' then
    snapshot := own_student.name;
  elsif target_field = 'class' then
    select coalesce(c.name, '') into snapshot from public.class_enrollments e
      join public.school_classes c on c.id = e.class_id
      where e.student_id = own_student.id and e.is_active
      order by e.created_at desc limit 1;
    snapshot := coalesce(snapshot, '');
  end if;
  if target_field = 'name' and clean_value = own_student.name then
    raise exception 'Requested value equals current value' using errcode = '22023';
  end if;

  insert into public.student_data_change_requests (student_id, requester_profile_id, field, current_value, requested_value, reason)
    values (own_student.id, actor, target_field, left(snapshot, 120), clean_value, clean_reason)
    returning * into result;
  insert into public.student_data_change_events (request_id, action, actor_id) values (result.id, 'submitted', actor);

  for recipient in select p.id from public.profiles p where p.role = 'administrator' loop
    perform school_private.emit_notification(recipient, 'account', 'normal',
      'Pengajuan perubahan data murid', 'Ada murid yang mengajukan perubahan data. Buka halaman Perubahan data untuk meninjaunya.',
      'student_data_change', result.id, 'student_data_change:' || result.id::text || ':submitted');
  end loop;
  return result;
end;
$$;

create function public.cancel_student_data_change(target_id uuid, expected_revision integer)
returns public.student_data_change_requests
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  result public.student_data_change_requests;
begin
  if not exists (select 1 from public.profiles p where p.id = actor and p.role = 'student') then
    raise exception 'Student account required' using errcode = '42501';
  end if;
  update public.student_data_change_requests r
    set status = 'cancelled', revision = r.revision + 1, updated_at = now()
    where r.id = target_id and r.requester_profile_id = actor and r.status = 'submitted' and r.revision = expected_revision
      and exists (select 1 from public.students s where s.id = r.student_id and s.profile_id = actor and s.is_active)
    returning r.* into result;
  if result.id is null then raise exception 'Request changed or unavailable' using errcode = '40001'; end if;
  insert into public.student_data_change_events (request_id, action, actor_id) values (result.id, 'cancelled', actor);
  return result;
end;
$$;

create function public.review_student_data_change(target_id uuid, expected_revision integer, decision text, note text)
returns public.student_data_change_requests
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  clean_note text := btrim(coalesce(note, ''));
  request public.student_data_change_requests;
  result public.student_data_change_requests;
begin
  perform 1 from public.profiles p where p.id = actor and p.role = 'administrator' for share;
  if not found then raise exception 'Administrator required' using errcode = '42501'; end if;
  if decision is null or decision not in ('approved','rejected') or char_length(clean_note) > 500
     or (decision = 'rejected' and char_length(clean_note) < 5) then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;

  select * into request from public.student_data_change_requests r where r.id = target_id for update;
  if request.id is null or request.status <> 'submitted' or request.revision is distinct from expected_revision then
    raise exception 'Request changed or unavailable' using errcode = '40001';
  end if;

  if decision = 'approved' and request.field = 'name' then
    update public.students s set name = btrim(request.requested_value) where s.id = request.student_id and s.is_active;
    if not found then raise exception 'Student registry entry is unavailable' using errcode = '55000'; end if;
  end if;

  update public.student_data_change_requests r
    set status = decision, review_note = clean_note, reviewed_by = actor, reviewed_at = now(),
        revision = r.revision + 1, updated_at = now()
    where r.id = request.id
    returning r.* into result;
  insert into public.student_data_change_events (request_id, action, actor_id) values (result.id, decision, actor);

  perform school_private.emit_notification(result.requester_profile_id, 'account', 'normal',
    case decision when 'approved' then 'Pengajuan perubahan datamu disetujui' else 'Pengajuan perubahan datamu belum disetujui' end,
    'Admin sekolah sudah meninjau pengajuanmu. Buka halaman Perubahan data untuk melihat catatannya.',
    'student_data_change', result.id, 'student_data_change:' || result.id::text || ':' || decision || ':' || result.revision::text);
  return result;
end;
$$;

revoke all on function public.submit_student_data_change(text, text, text),
  public.cancel_student_data_change(uuid, integer),
  public.review_student_data_change(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.submit_student_data_change(text, text, text),
  public.cancel_student_data_change(uuid, integer),
  public.review_student_data_change(uuid, integer, text, text) to authenticated;

alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal','account','habit_record','student_data_change'));

create or replace view public.audit_log with (security_invoker = on) as
select * from (
  select 'keamanan'::text as module, e.action as action, e.target_profile_id as record_id, e.actor_id, e.created_at as occurred_at
    from public.security_audit_events e
  union all
  select 'peran', r.old_role || ' → ' || r.new_role, r.profile_id, r.changed_by, r.changed_at from public.profile_role_changes r
  union all
  select 'tautan_akun', case when a.active then 'ditautkan' else 'dilepas' end, a.registry_id, a.actor_id, a.created_at
    from public.account_relationship_events a
  union all
  select 'supervisi', 'tahap ' || s.stage || case when s.published then ' (terbit)' else '' end, s.supervision_id, s.actor_id, s.created_at
    from public.academic_supervision_events s
  union all
  select 'nilai', 'revisi ' || n.revision, n.result_id, n.actor_id, n.created_at from public.assessment_result_events n
  union all
  select 'absensi', coalesce(c.old_status, 'kosong') || ' → ' || c.new_status, c.record_id, c.actor_id, c.created_at
    from public.attendance_changes c
  union all
  select 'kebiasaan', 'perubahan catatan', h.record_id, h.actor_id, h.created_at from public.habit_events h
  union all
  select 'jadwal', 'perubahan jadwal', l.schedule_id, l.actor_id, l.created_at from public.lesson_schedule_events l
  union all
  select 'dokumen', d.event_type, d.document_id, d.actor_profile_id, d.created_at from public.school_document_events d
  union all
  select 'umpan_balik', f.status, f.feedback_id, f.actor_id, f.created_at from public.task_feedback_events f
  union all
  select 'absensi_guru', t.event_type, t.attendance_id, t.actor_profile_id, t.created_at from public.teacher_attendance_events t
  union all
  select 'modul_ajar', m.status, m.module_id, m.actor_id, m.created_at from public.teaching_module_events m
  union all
  select 'perubahan_data', x.action, x.request_id, x.actor_id, x.created_at from public.student_data_change_events x
) events
where exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator', 'principal'));

commit;
