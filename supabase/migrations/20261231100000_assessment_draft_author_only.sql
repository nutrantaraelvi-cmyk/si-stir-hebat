begin;

-- Draf asesmen adalah kertas kerja guru (D31 no. 22, celah K-03). Sebelumnya administrator
-- dan kepala sekolah ikut membaca draf, nilai sementara, dan riwayatnya. Sekarang mereka
-- membacanya setelah terbit, sama seperti modul ajar, materi, dan umpan balik tugas.
create or replace function school_private.can_read_assessment(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.assessments a where a.id = target and (
    (a.author_id = (select auth.uid()) and school_private.can_write_journal(a.assignment_id))
    or (a.status = 'published' and (
      exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal'))
      or exists(select 1 from public.assessment_results r
        where r.assessment_id = a.id and school_private.can_read_student_feedback(r.student_id))
    ))
  ));
$$;

alter policy assessments_read on public.assessments using (
  (author_id = (select auth.uid()) and school_private.can_write_journal(assignment_id))
  or (status = 'published' and (
    exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal'))
    or school_private.can_read_assessment(id)
  ))
);

alter policy assessment_results_read on public.assessment_results using (
  school_private.can_manage_assessment(assessment_id)
  or (
    exists(select 1 from public.assessments a where a.id = assessment_results.assessment_id and a.status = 'published')
    and (
      exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal'))
      or school_private.can_read_student_feedback(student_id)
    )
  )
);

alter policy assessment_result_events_read on public.assessment_result_events using (
  exists(
    select 1 from public.assessment_results r
    join public.assessments a on a.id = r.assessment_id
    where r.id = assessment_result_events.result_id and (
      school_private.can_manage_assessment(r.assessment_id)
      or (a.status = 'published' and exists(
        select 1 from public.profiles p where p.id = (select auth.uid()) and p.role in ('administrator','principal')))
    )
  )
);

commit;
