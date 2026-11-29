-- Performance Advisor lint 0006 (multiple_permissive_policies):
-- merge the separate administrator and principal SELECT policies into one
-- policy per table. Access is unchanged: both roles can still read.

drop policy if exists deletion_requests_admin_read on public.deletion_requests;
drop policy if exists deletion_requests_principal_read on public.deletion_requests;

create policy deletion_requests_staff_read
  on public.deletion_requests
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('administrator', 'principal')
    )
  );

drop policy if exists retention_admin_read on public.retention_policies;
drop policy if exists retention_principal_read on public.retention_policies;

create policy retention_staff_read
  on public.retention_policies
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.role in ('administrator', 'principal')
    )
  );
