begin;

-- Permintaan penghapusan data (20261121090000) sudah punya tabel dan RPC, tetapi
-- tidak memberi tahu siapa pun. Kepala sekolah perlu tahu ada permintaan yang
-- menunggu keputusan, dan admin pengaju perlu tahu hasilnya agar bisa melaksanakan.
-- Isi notifikasi hanya petunjuk umum, tanpa nama atau deskripsi subjek.

alter table public.notifications drop constraint notifications_reference_type_check;
alter table public.notifications add constraint notifications_reference_type_check
  check (reference_type in ('announcement','absence_report','supervision','document','teaching_module','communication','assessment','class_material','task_feedback','teacher_attendance_correction','schedule_proposal','account','habit_record','student_data_change','deletion_request'));

create function school_private.notify_deletion_request() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid;
begin
  if tg_op = 'INSERT' then
    for recipient in select p.id from public.profiles p where p.role = 'principal' and p.id <> new.created_by loop
      perform school_private.emit_notification(recipient, 'system', 'important',
        'Permintaan penghapusan data menunggu keputusan',
        'Ada permintaan penghapusan data yang perlu Bapak/Ibu putuskan.',
        'deletion_request', new.id, 'deletion_request:' || new.id::text || ':pending');
    end loop;
  elsif old.status = 'pending' and new.status in ('approved', 'rejected') then
    perform school_private.emit_notification(new.created_by, 'system', 'normal',
      case new.status when 'approved' then 'Permintaan penghapusan data disetujui' else 'Permintaan penghapusan data ditolak' end,
      case new.status when 'approved' then 'Kepala sekolah menyetujui permintaan. Laksanakan sesuai prosedur retensi lalu catat pelaksanaannya.'
        else 'Kepala sekolah menolak permintaan. Buka halaman Penghapusan data untuk membaca catatannya.' end,
      'deletion_request', new.id, 'deletion_request:' || new.id::text || ':' || new.status);
  end if;
  return new;
end;
$$;

revoke all on function school_private.notify_deletion_request() from public, anon, authenticated;

create trigger deletion_requests_notify
  after insert or update of status on public.deletion_requests
  for each row execute function school_private.notify_deletion_request();

comment on function school_private.notify_deletion_request() is
  'Memberi tahu kepala sekolah saat permintaan penghapusan dibuat dan admin pengaju saat diputuskan.';

commit;
