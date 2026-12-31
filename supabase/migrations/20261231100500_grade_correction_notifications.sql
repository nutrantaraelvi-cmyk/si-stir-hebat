begin;

-- Nilai yang dikoreksi setelah terbit dikabarkan ke murid dan walinya (celah C-7 dan G-15).
-- Teksnya umum: nama, nilai, dan alasan koreksi hanya terbaca di halaman asesmen sesuai RLS.
-- Trigger menempel pada riwayat, bukan pada hasil, supaya tiap koreksi punya event_key sendiri.
create function school_private.notify_assessment_corrected() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  target record;
  recipient uuid;
begin
  if (new.old_score, new.old_not_participating) is not distinct from (new.score, new.not_participating) then
    return new;
  end if;

  select a.id, a.author_id, r.student_id into target
  from public.assessment_results r
  join public.assessments a on a.id = r.assessment_id
  where r.id = new.result_id and a.status = 'published';
  if target.id is null then return new; end if;

  for recipient in
    select audience.id from school_private.student_audience(target.student_id) audience(id)
    where audience.id <> target.author_id
  loop
    perform school_private.emit_notification(recipient, 'assessment', 'normal',
      'Hasil asesmen diperbarui', 'Guru memperbarui hasil asesmen yang sudah terbit. Buka asesmen untuk melihat hasil terbaru.',
      'assessment', target.id, 'assessment_result_event:' || new.id::text);
  end loop;
  return new;
end;
$$;

comment on function school_private.notify_assessment_corrected() is 'Mengabarkan koreksi nilai pada asesmen terbit kepada murid dan walinya, tanpa memuat nilai.';
revoke all on function school_private.notify_assessment_corrected() from public, anon, authenticated;

create trigger assessment_corrected_notification
  after insert on public.assessment_result_events
  for each row execute function school_private.notify_assessment_corrected();

commit;
