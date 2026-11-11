-- Forum posting already requires identity approval. Never generate a
-- provisional/anonymous student byline on newly created posts.
begin;
create or replace function private.forum_author_name() returns text
language sql stable security definer set search_path='' as $fn$
 select case
  when private.is_admin() then 'Administrator'
  when private.is_student_card_verified() then (
   select d.student_name from private.approved_students d
   where d.auth_user_id=auth.uid() and d.verification_status='verified'
  )
  when private.is_staff() and not exists (
   select 1 from private.approved_students d where d.auth_user_id=auth.uid()
  ) then 'Contributor'
  else null
 end;
$fn$;
-- Remove legacy provisional placeholders only for currently verified accounts.
update private.forum_threads t set author_name=d.student_name
from private.approved_students d
where t.author_id=d.auth_user_id and d.verification_status='verified'
 and t.author_name='Provisional Student' and t.deleted_at is null;
update private.forum_replies r set author_name=d.student_name
from private.approved_students d
where r.author_id=d.auth_user_id and d.verification_status='verified'
 and r.author_name='Provisional Student' and r.deleted_at is null;
commit;