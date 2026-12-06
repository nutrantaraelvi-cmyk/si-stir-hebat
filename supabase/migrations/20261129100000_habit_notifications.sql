begin;

-- Notifikasi otomatis 7 Kebiasaan.
--
-- 1. Wali mengisi catatan baru, atau menyunting catatan sehingga status kembali
--    'pending' -> guru yang ditugaskan di kelas aktif murid (sama dengan
--    school_private.can_validate_habits) menerima satu notifikasi per revisi.
-- 2. Guru memvalidasi catatan (status menjadi 'validated') -> murid berakun
--    aktif dan wali terverifikasi (school_private.student_audience) menerima
--    satu notifikasi per revisi.
--
-- Trigger AFTER berjalan dalam statement yang sama dengan perubahan catatan.
-- event_key memuat revisi sehingga validasi ulang setelah koreksi wali
-- menghasilkan notifikasi baru, sedangkan percobaan ulang revisi yang sama
-- ditolak oleh notifications_recipient_event_unique.
--
-- Isi notifikasi umum: tidak memuat nama anak, tanggal, catatan, atau
-- catatan validasi guru.

alter table public.notifications drop constraint notifications_category_check;
alter table public.notifications add constraint notifications_category_check
  check (category in ('announcement','absence_report','supervision','assessment','document','teaching_module','communication','learning','teacher_attendance','schedule','account','habit','system'));
alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal','account','habit_record'));

create function school_private.notify_habit_record() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
declare actor uuid := (select auth.uid());
begin
  if new.validation_status='pending'
     and (tg_op='INSERT' or (new.habits, new.notes) is distinct from (old.habits, old.notes)) then
    for recipient in
      select distinct t.profile_id from public.students s
        join public.class_enrollments e on e.student_id=s.id and e.is_active
        join public.teacher_assignments a on a.class_id=e.class_id and a.is_active
        join public.teachers t on t.id=a.teacher_id and t.is_active
        join public.profiles p on p.id=t.profile_id and p.role='teacher'
        where s.id=new.student_id and s.is_active and t.profile_id is distinct from actor
    loop
      perform school_private.emit_notification(recipient,'habit','normal',
        'Catatan 7 Kebiasaan menunggu validasi','Wali murid mengisi catatan 7 Kebiasaan. Buka halaman 7 Kebiasaan untuk meninjaunya.',
        'habit_record',new.id,'habit:'||new.id::text||':submitted:'||new.revision::text);
    end loop;
  elsif tg_op='UPDATE' and new.validation_status='validated' and old.validation_status is distinct from 'validated' then
    for recipient in
      select a.id from school_private.student_audience(new.student_id) a(id) where a.id is distinct from actor
    loop
      perform school_private.emit_notification(recipient,'habit','normal',
        'Catatan 7 Kebiasaan divalidasi','Guru telah memvalidasi catatan 7 Kebiasaan. Buka halaman 7 Kebiasaan untuk melihat catatan guru.',
        'habit_record',new.id,'habit:'||new.id::text||':validated:'||new.revision::text);
    end loop;
  end if;
  return new;
end;
$$;

create trigger habit_record_notification after insert or update on public.habit_records
  for each row execute function school_private.notify_habit_record();

revoke all on function school_private.notify_habit_record() from public, anon, authenticated;

commit;
