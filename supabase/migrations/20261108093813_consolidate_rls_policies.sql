-- Preserve access rules while evaluating one SELECT policy per role/table.
begin;
drop policy departments_admin on public.departments;
drop policy subjects_admin on public.subjects;
create policy departments_insert on public.departments for insert to authenticated
with check ((select private.is_admin()));
create policy departments_update on public.departments for update to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy departments_delete on public.departments for delete to authenticated
using ((select private.is_admin()));
create policy subjects_insert on public.subjects for insert to authenticated
with check ((select private.is_admin()));
create policy subjects_update on public.subjects for update to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy subjects_delete on public.subjects for delete to authenticated
using ((select private.is_admin()));
drop policy notes_public on public.notes;
drop policy notes_staff_read on public.notes;
create policy notes_public on public.notes for select to anon using (status = 'published');
create policy notes_authenticated_read on public.notes for select to authenticated
using (status = 'published' or (select private.is_admin()) or
 ((select private.is_staff()) and contributor_id = (select auth.uid())));
commit;
