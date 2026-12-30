begin;

-- Satu murid yang sakit atau sudah pindah menahan publikasi nilai sekelas, sehingga guru
-- terpaksa mengarang angka. Status "tidak ikut" ditandai guru dengan sengaja: berbeda dari
-- kosong (belum dinilai) dan dari nol (nilai yang sah), dan tidak punya angka.
alter table public.assessment_results
  add column not_participating boolean not null default false,
  add constraint assessment_results_not_participating_check check (not not_participating or score is null);
alter table public.assessment_result_events
  add column old_not_participating boolean not null default false,
  add column not_participating boolean not null default false;
grant update (not_participating) on public.assessment_results to authenticated;

comment on column public.assessment_results.not_participating is 'Tidak ikut asesmen: boleh terbit tanpa nilai dan tidak masuk rata-rata.';
comment on column public.assessment_results.score is 'Nilai (0 – maximum_score); NULL = belum dinilai, atau tidak ikut bila not_participating.';
comment on column public.assessment_result_events.old_not_participating is 'Status tidak ikut sebelum diubah.';
comment on column public.assessment_result_events.not_participating is 'Status tidak ikut sesudah diubah.';
comment on column public.assessments.graded_count is 'Jumlah peserta yang sudah dinilai atau ditandai tidak ikut.';

create or replace function school_private.guard_assessment() returns trigger
language plpgsql security definer set search_path='' as $$
declare first_day date; last_day date;
begin
  if new.author_id is distinct from (select auth.uid()) or not school_private.can_write_journal(new.assignment_id) then
    raise exception 'Assigned teacher required' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    -- Only internal triggers can write revision/count columns (no client column grants).
    if new.revision = old.revision + 1 and
      (new.title,new.assessment_type,new.held_on,new.maximum_score,new.status) is not distinct from
      (old.title,old.assessment_type,old.held_on,old.maximum_score,old.status) then
      new.updated_at := now();
      return new;
    end if;
    if old.status <> 'draft' then raise exception 'Published assessment metadata is fixed' using errcode = '23514'; end if;
    if exists(select 1 from public.assessment_results r where r.assessment_id = old.id and r.score > new.maximum_score) then
      raise exception 'Maximum score below existing results' using errcode = '23514';
    end if;
    if new.status = 'published' then
      if new.held_on > (now() at time zone 'Asia/Makassar')::date
        or not exists(select 1 from public.assessment_results r where r.assessment_id = old.id)
        or exists(select 1 from public.assessment_results r where r.assessment_id = old.id and r.score is null and not r.not_participating) then
        raise exception 'All participants must be graded or marked as not participating before publication' using errcode = '23514';
      end if;
      new.published_at := now();
    end if;
    new.revision := old.revision + 1;
    new.updated_at := now();
  end if;
  select c.id,c.name,s.name,y.starts_on,y.ends_on into new.class_id,new.class_name,new.subject_name,first_day,last_day
    from public.teacher_assignments a join public.school_classes c on c.id = a.class_id
    join public.subjects s on s.id = a.subject_id join public.academic_years y on y.id = c.academic_year_id
    where a.id = new.assignment_id;
  if first_day is null or new.held_on not between first_day and last_day then
    raise exception 'Assessment date must be within the academic year' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function school_private.guard_assessment_result() returns trigger
language plpgsql security definer set search_path = '' as $$
declare assessment public.assessments;
begin
  select * into assessment from public.assessments where id = old.assessment_id for update;
  if not school_private.can_manage_assessment(assessment.id) then
    raise exception 'Assigned teacher required' using errcode = '42501';
  end if;
  if new.score > assessment.maximum_score then
    raise exception 'Score exceeds assessment maximum' using errcode = '23514';
  end if;
  if assessment.status = 'published' and ((new.score is null and not new.not_participating)
    or char_length(btrim(new.change_reason)) < 5 or new.change_reason !~ '[^[:space:]]') then
    raise exception 'Published correction requires a result and reason' using errcode = '23514';
  end if;
  if char_length(new.change_reason) > 1000 then
    raise exception 'Correction reason is too long' using errcode = '23514';
  end if;
  new.revision := old.revision + 1;
  new.updated_at := now();
  insert into public.assessment_result_events(result_id,old_score,score,old_not_participating,not_participating,feedback,change_reason,revision)
    values (new.id,old.score,new.score,old.not_participating,new.not_participating,new.feedback,new.change_reason,new.revision);
  -- This column is an input for this mutation only; a later correction must
  -- supply its own reason instead of silently reusing an earlier explanation.
  new.change_reason := '';
  return new;
end;
$$;

create or replace function school_private.audit_assessment_result() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.assessments set revision = revision + 1,
    graded_count = graded_count + (new.score is not null or new.not_participating)::integer
      - (old.score is not null or old.not_participating)::integer
    where id = new.assessment_id;
  return new;
end;
$$;

commit;
