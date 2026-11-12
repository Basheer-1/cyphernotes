begin;
-- Old one-argument path must not bypass current-number confirmation.
revoke execute on function public.update_my_contributor_phone(text) from authenticated;
revoke execute on function private.update_my_contributor_phone(text) from authenticated;

create function private.update_my_contributor_phone(
  p_phone text, p_existing_phone text default null
) returns void language plpgsql security definer set search_path='' as $fn$
declare application_id uuid;
declare old_phone text;
begin
 if auth.uid() is null or not (private.is_student_card_verified() or private.is_staff())
  or p_phone is null or p_phone !~ '^[+]923[0-9]{9}$'
 then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,71));
 select phone into old_phone from private.contributor_applications
 where user_id=auth.uid() and phone is not null
 order by updated_at desc,id desc limit 1;
 -- A previously saved phone must be confirmed before a replacement.
 -- Accounts with a null phone after conflict cleanup use verified login recovery.
 if old_phone is not null and old_phone is distinct from p_existing_phone then
  raise exception 'Existing phone does not match' using errcode='P0001';
 end if;
 select id into application_id from private.contributor_applications
 where user_id=auth.uid() order by
 case when status='approved' then 0 else 1 end, created_at desc,id desc limit 1;
 if application_id is null then raise exception 'No contributor application found';end if;
 update private.contributor_applications set phone=p_phone,updated_at=now()
 where id=application_id;
end $fn$;
revoke all on function private.update_my_contributor_phone(text,text) from public,anon;
grant execute on function private.update_my_contributor_phone(text,text) to authenticated;

create function public.update_my_contributor_phone(
  p_phone text, p_existing_phone text default null
) returns void language sql security invoker set search_path='' as $fn$
 select private.update_my_contributor_phone(p_phone,p_existing_phone);
$fn$;
revoke all on function public.update_my_contributor_phone(text,text) from public,anon;
grant execute on function public.update_my_contributor_phone(text,text) to authenticated;
commit;