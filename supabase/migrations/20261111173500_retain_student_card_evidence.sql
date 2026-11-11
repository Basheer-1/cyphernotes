-- Retain reviewed Student Cards as private verification evidence.
-- Do not restore previously deleted files. New reviewed files remain private.
begin;
create function private.can_remove_unsubmitted_card(p_path text)
returns boolean language sql stable security definer set search_path='' as $func$
 select auth.uid() is not null
  and private.is_student()
  and p_path like auth.uid()::text||'/%'
  and not exists(select 1 from private.student_card_submissions c where c.object_path=p_path);
$func$;
revoke all on function private.can_remove_unsubmitted_card(text) from public,anon;
grant execute on function private.can_remove_unsubmitted_card(text) to authenticated;
drop policy if exists student_cards_owner_cleanup on storage.objects;
create policy student_cards_owner_cleanup on storage.objects for delete to authenticated
 using (
  bucket_id='student-cards'
  and (
   private.is_admin()
   or private.can_remove_unsubmitted_card(name)
  )
 );

create function private.admin_retained_student_cards(p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege; end if;
 if p_page is null or p_page not between 1 and 10000 then
  raise exception 'Invalid page'; end if;
 return coalesce((
  select jsonb_agg(x) from (
   select c.student_id,d.student_name,d.department,d.verification_status,
          c.decision,c.submitted_at,c.reviewed_at,c.reason,
          exists(
           select 1 from storage.objects o
           where o.bucket_id='student-cards' and o.name=c.object_path
          ) as image_available
   from private.student_card_submissions c
   join private.approved_students d on d.student_id=c.student_id
   where c.decision in ('approved','rejected')
   order by c.reviewed_at desc nulls last,c.student_id
   limit 21 offset (p_page-1)*20
  ) x
 ),'[]'::jsonb);
end $$;
revoke all on function private.admin_retained_student_cards(integer) from public,anon;
grant execute on function private.admin_retained_student_cards(integer) to authenticated;
create function public.admin_retained_student_cards(p_page integer default 1)
returns jsonb language sql security invoker set search_path='' as $$
 select private.admin_retained_student_cards(p_page)
$$;
revoke all on function public.admin_retained_student_cards(integer) from public,anon;
grant execute on function public.admin_retained_student_cards(integer) to authenticated;
comment on function public.admin_retained_student_cards(integer)
 is 'Admin-only paged Student Card evidence; original images remain in private Storage and may be unavailable if deleted before retention release.';
commit;
