-- Tiga policy UPDATE belum punya WITH CHECK. PostgreSQL memakai ulang USING
-- sebagai pemeriksaan baris baru, jadi perilakunya tidak berubah; migrasi ini
-- menuliskannya secara eksplisit agar aturan tidak bergantung pada perilaku
-- implisit itu dan agar tes invarian RLS (supabase/tests/rls_invariants.sql)
-- bisa mewajibkan WITH CHECK pada setiap policy UPDATE.

begin;

alter policy academic_supervisions_update on public.academic_supervisions
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'principal'
    )
  );

alter policy class_materials_update on public.class_materials
  with check (
    author_id = (select auth.uid())
    and school_private.can_write_journal(assignment_id)
  );

alter policy teaching_modules_update on public.teaching_modules
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          p.role = 'principal'
          or (
            p.role = 'teacher'
            and teaching_modules.author_id = p.id
            and school_private.can_write_journal(teaching_modules.assignment_id)
          )
        )
    )
  );

commit;
