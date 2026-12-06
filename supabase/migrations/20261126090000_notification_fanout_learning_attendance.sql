begin;

-- Notifikasi otomatis tahap 2: materi/tugas, umpan balik tugas, keputusan laporan wali,
-- koreksi absensi guru, dan usulan jadwal. Judul dan isi sengaja umum: isi sumber
-- (judul tugas, alasan, catatan) tidak disalin ke notifikasi.

alter table public.notifications drop constraint notifications_category_check;
alter table public.notifications add constraint notifications_category_check
  check (category in ('announcement','absence_report','supervision','assessment','document','teaching_module','communication','learning','teacher_attendance','schedule','system'));
alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal'));

-- Murid aktif yang punya akun murid, ditambah wali terverifikasi yang berperan wali.
create function school_private.student_audience(target_student uuid) returns setof uuid
language sql stable security definer set search_path='' as $$
  select p.id from public.students s join public.profiles p on p.id=s.profile_id and p.role='student'
    where s.id=target_student and s.is_active
  union
  select p.id from public.students s
    join public.parent_student_relationships r on r.student_id=s.id
    join public.profiles p on p.id=r.parent_profile_id and p.role='parent'
    where s.id=target_student and s.is_active;
$$;

create function school_private.notify_school_event_v2() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  recipient uuid;
  event_key_value text;
begin
  if tg_table_name='class_materials' then
    if old.status='draft' and new.status='published' then
      event_key_value:='class_material:'||new.id::text||':published';
      for recipient in
        select distinct a.id from public.class_enrollments e
        join public.school_classes c on c.id=e.class_id and c.is_active
        cross join lateral school_private.student_audience(e.student_id) a(id)
        where e.class_id=new.class_id and e.is_active and a.id<>new.author_id
      loop
        if new.kind='task' then
          perform school_private.emit_notification(recipient,'learning','important','Tugas baru','Ada tugas kelas baru yang perlu dikerjakan.','class_material',new.id,event_key_value);
        else
          perform school_private.emit_notification(recipient,'learning','normal','Materi baru','Ada materi kelas baru yang dapat dibaca.','class_material',new.id,event_key_value);
        end if;
      end loop;
    end if;
  elsif tg_table_name='task_feedback' then
    if old.status='draft' and new.status='published' then
      for recipient in select a.id from school_private.student_audience(new.student_id) a(id) loop
        perform school_private.emit_notification(recipient,'learning','normal','Umpan balik tugas tersedia','Guru telah memberikan umpan balik pada tugas.','task_feedback',new.id,'task_feedback:'||new.id::text||':published');
      end loop;
    end if;
  elsif tg_table_name='guardian_absence_reports' then
    if old.status='submitted' and new.status in ('confirmed','rejected') then
      perform school_private.emit_notification(new.parent_profile_id,'absence_report','normal',
        case when new.status='confirmed' then 'Laporan ketidakhadiran dikonfirmasi' else 'Laporan ketidakhadiran ditolak' end,
        'Guru telah meninjau laporan ketidakhadiran yang Anda kirim.','absence_report',new.id,
        'absence_report:'||new.id::text||':'||new.status||':'||new.revision::text);
    end if;
  elsif tg_table_name='teacher_attendance_corrections' then
    if tg_op='INSERT' then
      for recipient in select p.id from public.profiles p where p.role='principal' and p.id<>new.requester_profile_id loop
        perform school_private.emit_notification(recipient,'teacher_attendance','important','Koreksi absensi guru menunggu persetujuan','Ada pengajuan koreksi absensi guru yang perlu ditinjau.','teacher_attendance_correction',new.id,'teacher_attendance_correction:'||new.id::text||':pending');
      end loop;
    elsif old.status='pending' and new.status in ('approved','rejected') then
      perform school_private.emit_notification(new.requester_profile_id,'teacher_attendance','normal',
        case when new.status='approved' then 'Koreksi absensi disetujui' else 'Koreksi absensi ditolak' end,
        'Kepala sekolah telah meninjau pengajuan koreksi absensi Anda.','teacher_attendance_correction',new.id,
        'teacher_attendance_correction:'||new.id::text||':'||new.status);
    end if;
  elsif tg_table_name='schedule_proposals' then
    if tg_op='INSERT' then
      for recipient in select p.id from public.profiles p where p.role='administrator' and p.id<>new.author_id loop
        perform school_private.emit_notification(recipient,'schedule','important','Usulan perubahan jadwal','Ada usulan perubahan jadwal pelajaran yang perlu diputuskan.','schedule_proposal',new.id,'schedule_proposal:'||new.id::text||':pending');
      end loop;
    elsif old.status='pending' and new.status in ('accepted','rejected') then
      perform school_private.emit_notification(new.author_id,'schedule','normal',
        case when new.status='accepted' then 'Usulan jadwal diterima' else 'Usulan jadwal ditolak' end,
        'Administrator telah memutuskan usulan perubahan jadwal Anda.','schedule_proposal',new.id,
        'schedule_proposal:'||new.id::text||':'||new.status);
    end if;
  end if;
  return new;
end;
$$;

create trigger class_material_notification after update of status on public.class_materials
  for each row execute function school_private.notify_school_event_v2();
create trigger task_feedback_notification after update of status on public.task_feedback
  for each row execute function school_private.notify_school_event_v2();
create trigger absence_report_decision_notification after update of status on public.guardian_absence_reports
  for each row execute function school_private.notify_school_event_v2();
create trigger teacher_attendance_correction_notification after insert or update of status on public.teacher_attendance_corrections
  for each row execute function school_private.notify_school_event_v2();
create trigger schedule_proposal_notification after insert or update of status on public.schedule_proposals
  for each row execute function school_private.notify_school_event_v2();

revoke all on function school_private.student_audience(uuid), school_private.notify_school_event_v2() from public, anon, authenticated;

commit;
