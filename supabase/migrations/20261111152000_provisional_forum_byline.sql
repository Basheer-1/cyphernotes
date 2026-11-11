begin;
-- Provisional students may participate for 72 hours, but cannot publicly
-- impersonate a university-verified identity in discussion byline.
create or replace function private.forum_author_name() returns text
language sql stable security definer set search_path='' as $$
 select case
   when private.is_admin() then 'Administrator'
   when exists(select 1 from private.approved_students d
     where d.auth_user_id=auth.uid()
       and d.verification_status in ('pending','submitted')
       and d.provisional_until>now()) then 'Provisional Student'
   else coalesce((select d.student_name from private.approved_students d
     where d.auth_user_id=auth.uid() and private.is_student()),'Contributor')
 end;
$$;
commit;
