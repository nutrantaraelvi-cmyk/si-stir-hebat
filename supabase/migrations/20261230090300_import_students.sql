begin;

-- Impor murid dan kelasnya dari scripts/impor-murid.mjs. Hanya service_role (operator)
-- yang boleh memanggil. Semua baris diperiksa dulu; bila ada satu masalah, tidak ada yang
-- disimpan dan daftar masalahnya dikembalikan. Aman diulang: murid yang sudah ada di kelas
-- yang sama dihitung sebagai tidak berubah.
create function public.import_students(actor uuid, entries jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  year_id uuid;
  problems jsonb;
  created integer;
  enrolled integer;
begin
  if not exists(select 1 from public.profiles p where p.id=actor and p.role='administrator') then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if jsonb_typeof(entries) is distinct from 'array' then
    raise exception 'Expected a list of students' using errcode='22023';
  end if;
  if jsonb_array_length(entries) not between 1 and 1000 then
    raise exception 'Expected 1 to 1000 students' using errcode='22023';
  end if;
  begin
    select id into strict year_id from public.academic_years where is_active;
  exception when no_data_found or too_many_rows then
    raise exception 'Exactly one active academic year required' using errcode='55000';
  end;

  with incoming as (
    select e.line, e.code, btrim(e.name) as name, btrim(e.class) as class_name, c.id as class_id, c.capacity,
      s.id as student_id, s.name as stored_name, s.is_active as student_active, n.class_id as enrolled_class,
      count(*) over (partition by e.code) as same_code
    from jsonb_to_recordset(entries) as e(line integer, code text, name text, class text)
    left join public.school_classes c on c.academic_year_id=year_id and c.is_active and lower(c.name)=lower(btrim(e.class))
    left join public.students s on s.code=e.code
    left join public.class_enrollments n on n.student_id=s.id and n.academic_year_id=year_id and n.is_active
  ), found as (
    select line, case
      when line is null or code is null or code !~ '^[A-Z0-9_-]{1,30}$' then 'kode tidak valid'
      when same_code>1 then 'kode muncul lebih dari sekali'
      when name is null or char_length(name) not between 1 and 120 then 'nama kosong atau lebih dari 120 karakter'
      when class_id is null then 'kelas tidak ditemukan pada tahun ajaran aktif'
      when student_id is not null and lower(regexp_replace(stored_name,'\s+',' ','g'))<>lower(regexp_replace(name,'\s+',' ','g')) then 'kode sudah dipakai murid dengan nama lain'
      when not student_active then 'murid ini berstatus nonaktif'
      when enrolled_class<>class_id then 'murid sudah terdaftar di kelas lain'
    end as message from incoming
    union all
    select min(line), 'kapasitas '||class_name||' tidak cukup' from (
      select i.line, i.class_id, i.capacity, c.name as class_name, i.enrolled_class
      from incoming i join public.school_classes c on c.id=i.class_id) q
    where enrolled_class is null
    group by class_id, capacity, class_name
    having count(*)+(select count(*) from public.class_enrollments x where x.class_id=q.class_id and x.is_active)>capacity
  )
  select jsonb_agg(jsonb_build_object('line',line,'message',message) order by line) into problems from found where message is not null;
  if problems is not null then
    return jsonb_build_object('saved',false,'problems',problems);
  end if;

  insert into public.students(code,name,created_by)
    select e.code, btrim(e.name), actor from jsonb_to_recordset(entries) as e(code text, name text)
    on conflict (code) do nothing;
  get diagnostics created = row_count;
  insert into public.class_enrollments(student_id,class_id,created_by)
    select s.id, c.id, actor
    from jsonb_to_recordset(entries) as e(code text, class text)
    join public.students s on s.code=e.code
    join public.school_classes c on c.academic_year_id=year_id and c.is_active and lower(c.name)=lower(btrim(e.class))
    where not exists(select 1 from public.class_enrollments n where n.student_id=s.id and n.academic_year_id=year_id and n.is_active);
  get diagnostics enrolled = row_count;
  return jsonb_build_object('saved',true,'created',created,'enrolled',enrolled,'unchanged',jsonb_array_length(entries)-enrolled);
end;
$$;
revoke all on function public.import_students(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.import_students(uuid,jsonb) to service_role;
comment on function public.import_students(uuid,jsonb) is 'Operator: impor murid dan keanggotaan kelas pada tahun ajaran aktif, semua atau tidak sama sekali.';

commit;
