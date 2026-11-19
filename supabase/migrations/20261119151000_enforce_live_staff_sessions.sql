begin;
-- The staff path must validate the *live* Auth session too; revoked Council
-- sessions must not retain admin privileges on direct database API calls.
create or replace function private.is_staff() returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.staff_members m
 join auth.sessions s on s.user_id=m.user_id
 where m.user_id=auth.uid()
 and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now())
 and (m.source='legacy' or private.is_student()));
$fn$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists(select 1 from public.staff_members m
 join auth.sessions s on s.user_id=m.user_id
 where m.user_id=auth.uid() and m.role='admin'
 and s.id::text=auth.jwt()->>'session_id'
 and (s.not_after is null or s.not_after>now())
 and (m.source='legacy' or private.is_student()));
$fn$;

commit;
