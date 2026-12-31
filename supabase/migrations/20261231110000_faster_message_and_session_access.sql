begin;

-- Policy baca pesan dan sesi absensi tidak lagi memeriksa setiap baris tabel.
--
-- Sebelumnya fungsi aturan (SECURITY DEFINER, beberapa join) dipanggil sekali per baris,
-- termasuk untuk baris milik orang lain. Diukur di PostgreSQL 17 lokal dengan 10.000 pesan
-- contoh: membuka Pesan 5,6 detik, dan 15 wali bersamaan rata-rata 10 detik, melewati batas
-- 8 detik Supabase. Sekarang ID yang menyangkut akun ini dikumpulkan sekali per kueri.
-- Siapa yang boleh membaca apa tidak berubah.

create function school_private.own_assignment_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.teacher_assignments a
  join public.teachers t on t.id = a.teacher_id
  where t.profile_id = (select auth.uid());
$$;
comment on function school_private.own_assignment_ids() is
  'Semua penugasan guru ini, termasuk yang nonaktif. Hanya saringan awal; hak akhir tetap diputuskan fungsi aturan.';

create function school_private.attendance_class_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.school_classes c where school_private.can_manage_attendance(c.id);
$$;
comment on function school_private.attendance_class_ids() is
  'Kelas yang absensinya boleh dikelola akun ini.';

create function school_private.own_attendance_session_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.session_id from public.profiles p
  join public.students s on s.profile_id = p.id
  join public.attendance_records r on r.student_id = s.id
  where p.id = (select auth.uid()) and p.role = 'student';
$$;
comment on function school_private.own_attendance_session_ids() is
  'Sesi absensi yang memuat murid pemilik akun ini.';

revoke all on function school_private.own_assignment_ids(), school_private.attendance_class_ids(),
  school_private.own_attendance_session_ids() from public, anon, authenticated;
grant execute on function school_private.own_assignment_ids(), school_private.attendance_class_ids(),
  school_private.own_attendance_session_ids() to authenticated;

-- Baris pertama adalah syarat yang sudah terkandung di can_communicate, jadi hanya
-- menyingkirkan baris yang pasti ditolak sebelum fungsi yang mahal dipanggil.
alter policy communication_messages_read on public.communication_messages using (
  (parent_profile_id = (select auth.uid()) or assignment_id in (select school_private.own_assignment_ids()))
  and school_private.can_communicate(assignment_id, student_id, parent_profile_id)
);

-- Cabang guru memakai class_id baris itu sendiri, bukan membaca ulang attendance_sessions:
-- baris yang baru dibuat belum terlihat oleh fungsi, sehingga INSERT ... RETURNING ditolak.
alter policy attendance_sessions_read on public.attendance_sessions using (
  exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal'))
  or class_id in (select school_private.attendance_class_ids())
  or id in (select school_private.own_attendance_session_ids())
);

commit;
