begin;

-- Ringkasan ananda (celah C-1, ALUR_ORANG_TUA bagian 7): satu baris per anak yang tertaut dan
-- aktif. Wali tidak punya hak baca langsung ke students dan class_enrollments, jadi fungsinya
-- definer di skema privat dan dibuka lewat pembungkus invoker, seperti guardian_attendance().
-- Tidak memuat apakah anak sudah mengumpulkan tugas: RBAC tidak memberi wali akses pengumpulan.
-- attendance_today null berarti sesi belum dibuka; status null berarti sesi ada tetapi belum diisi.
create function school_private.guardian_overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', child.id,
      'name', child.name,
      'class_name', (
        select c.name from public.class_enrollments e
        join public.school_classes c on c.id = e.class_id and c.is_active
        where e.student_id = child.id and e.is_active
        order by e.created_at desc, e.id limit 1
      ),
      'attendance_today', (
        select jsonb_build_object('status', r.status, 'updated_at', r.updated_at)
        from public.attendance_records r
        join public.attendance_sessions s on s.id = r.session_id
        where r.student_id = child.id and s.held_on = day.today
        order by r.updated_at desc nulls last, r.id limit 1
      ),
      'tasks_due', (
        select jsonb_build_object('count', count(*), 'nearest_due_on', min(m.due_on))
        from public.class_materials m
        where m.kind = 'task' and m.status = 'published' and m.due_on between day.today and day.today + 3
          and exists(
            select 1 from public.class_enrollments e
            join public.school_classes c on c.id = e.class_id and c.is_active
            where e.student_id = child.id and e.is_active and e.class_id = m.class_id
          )
      ),
      'pending_reports', (
        select count(*) from public.guardian_absence_reports r
        where r.student_id = child.id and r.parent_profile_id = parent.id and r.status = 'submitted'
      ),
      'habit_today', (
        select h.validation_status from public.habit_records h
        where h.student_id = child.id and h.record_date = day.today
      )
    )
    order by child.name, child.id
  ), '[]'::jsonb)
  from public.profiles parent
  join public.parent_student_relationships link on link.parent_profile_id = parent.id
  join public.students child on child.id = link.student_id and child.is_active
  cross join (select (now() at time zone 'Asia/Makassar')::date as today) day
  where parent.id = (select auth.uid()) and parent.role = 'parent';
$$;

create function public.guardian_overview() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select school_private.guardian_overview();
$$;

comment on function school_private.guardian_overview() is 'Ringkasan hari ini (WITA) per anak aktif yang tertaut dengan wali pemanggil; array kosong bagi peran lain.';
comment on function public.guardian_overview() is 'Pembungkus school_private.guardian_overview() untuk wali.';

revoke all on function school_private.guardian_overview(), public.guardian_overview() from public, anon, authenticated;
grant execute on function school_private.guardian_overview(), public.guardian_overview() to authenticated;

commit;
