begin;

-- Notifikasi asesmen terbit dan hitungan belum dibaca.
--
-- Publikasi tetap memakai transisi server yang sudah ada: UPDATE status draft ->
-- published yang divalidasi school_private.guard_assessment. Trigger AFTER di
-- bawah berjalan di dalam statement yang sama, sehingga publikasi dan notifikasi
-- berhasil atau gagal bersama-sama.
--
-- Audiens = snapshot peserta (assessment_results) x izin hasil saat publikasi
-- (student_audience: siswa aktif, akun berperan student, wali dengan relasi
-- terverifikasi yang berperan parent). Akun pending, siswa nonaktif, relasi yang
-- sudah dicabut, dan murid di luar snapshot tidak menerima notifikasi.
--
-- Deduplikasi: DISTINCT per penerima (wali dengan dua anak pada asesmen yang sama
-- mendapat satu notifikasi), ditambah constraint unik
-- notifications_recipient_event_unique(recipient_profile_id, event_key) dengan
-- event_key 'assessment:<id>:published' dan ON CONFLICT DO NOTHING di
-- emit_notification. Publikasi bersamaan diserialkan oleh row lock UPDATE;
-- transaksi kedua melihat status 'published' dan ditolak guard. Jika pun dua
-- transaksi menulis notifikasi, indeks unik menjamin paling banyak satu baris.
--
-- Judul/isi umum: tidak memuat nama anak, kode siswa, nilai, umpan balik, atau
-- alasan koreksi.

create function school_private.notify_assessment_published() returns trigger
language plpgsql security definer set search_path='' as $$
declare recipient uuid;
begin
  if old.status='draft' and new.status='published' then
    for recipient in
      select distinct a.id from public.assessment_results r
      cross join lateral school_private.student_audience(r.student_id) a(id)
      where r.assessment_id=new.id and a.id<>new.author_id
    loop
      perform school_private.emit_notification(recipient,'assessment','normal',
        'Hasil asesmen diterbitkan','Guru telah menerbitkan hasil asesmen. Buka asesmen untuk melihat hasil yang tersedia untuk akun Anda.',
        'assessment',new.id,'assessment:'||new.id::text||':published');
    end loop;
  end if;
  return new;
end;
$$;

create trigger assessment_published_notification after update of status on public.assessments
  for each row execute function school_private.notify_assessment_published();

revoke all on function school_private.notify_assessment_published() from public, anon, authenticated;

-- Hitungan belum dibaca milik akun aktif. SECURITY INVOKER: RLS
-- notifications_read_own tetap berlaku. Memakai indeks parsial
-- notifications_unread_idx, tanpa mengirim daftar ke browser.
create function public.count_unread_notifications() returns integer
language sql stable security invoker set search_path='' as $$
  select count(*)::integer from public.notifications n
    where n.recipient_profile_id=(select auth.uid()) and n.read_at is null;
$$;

revoke all on function public.count_unread_notifications() from public, anon, authenticated;
grant execute on function public.count_unread_notifications() to authenticated;

commit;
