begin;
create function private.clear_my_member_notifications()
returns integer language plpgsql security definer set search_path='' as $fn$
declare affected integer;
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege;end if;
 delete from private.member_notifications where user_id=auth.uid();
 get diagnostics affected = row_count;
 return affected;
end $fn$;
revoke all on function private.clear_my_member_notifications() from public,anon;
grant execute on function private.clear_my_member_notifications() to authenticated;
create function public.clear_my_member_notifications()
returns integer language sql security invoker set search_path='' as $fn$
 select private.clear_my_member_notifications();
$fn$;
revoke all on function public.clear_my_member_notifications() from public,anon;
grant execute on function public.clear_my_member_notifications() to authenticated;
commit;