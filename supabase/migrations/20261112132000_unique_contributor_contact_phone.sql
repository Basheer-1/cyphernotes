-- Enforce one contact phone across contributor applicants while retaining
-- approvals and notes. Conflicting approved records lose only the phone.
begin;
alter table private.contributor_applications alter column phone drop not null;

-- Normalize all conflicting phone associations to null. Both owners must
-- supply fresh unique contact information; no status or member roles change.
do $pl$
declare u record;
begin
 for u in
  select distinct a.user_id
  from private.contributor_applications a
  where a.phone in (
   select phone from private.contributor_applications
    where phone is not null group by phone having count(distinct user_id)>1
  )
 loop
  perform private.send_member_notification(
   u.user_id,'account','Contributor phone update required',
   'Your contributor contact phone was reset because it was shared with another student. Your contributor role and notes are unchanged. Please add a unique number.',
   '/profile/contribute');
 end loop;
end $pl$;
update private.contributor_applications a set phone=null
where a.phone in (
 select phone from private.contributor_applications
 where phone is not null group by phone having count(distinct user_id)>1
);
-- Historical applications of one user may have shared a phone. Keep only
-- the latest non-null association for that user.
with duplicate_owner as (
 select id,row_number() over(partition by phone order by updated_at desc,id desc) rn
 from private.contributor_applications where phone is not null
)
update private.contributor_applications a set phone=null
from duplicate_owner d where a.id=d.id and d.rn>1;

create unique index contributor_applications_unique_phone
on private.contributor_applications(phone) where phone is not null;

create function private.guard_unique_contributor_phone() returns trigger
language plpgsql security definer set search_path='' as $fn$
begin
 if new.phone is not null then
  if new.phone !~ '^[+]923[0-9]{9}$' then raise exception 'Invalid phone number';end if;
  -- One current phone association per user across their application history.
  update private.contributor_applications set phone=null
  where user_id=new.user_id and id<>new.id and phone is not null;
 end if;
 return new;
end $fn$;
create trigger unique_contributor_phone
before insert or update of phone on private.contributor_applications
for each row execute function private.guard_unique_contributor_phone();

create function private.my_contributor_phone_status() returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
declare p text;
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege;end if;
 select phone into p from private.contributor_applications
 where user_id=auth.uid() and phone is not null
 order by updated_at desc limit 1;
 return jsonb_build_object(
  'has_application',exists(select 1 from private.contributor_applications where user_id=auth.uid()),
  'has_phone',p is not null,
  'masked_phone',case when p is not null then '******'||right(p,4) end
 );
end $fn$;
revoke all on function private.my_contributor_phone_status() from public,anon;
grant execute on function private.my_contributor_phone_status() to authenticated;
create function public.my_contributor_phone_status() returns jsonb
language sql security invoker set search_path='' as $fn$
 select private.my_contributor_phone_status();
$fn$;
revoke all on function public.my_contributor_phone_status() from public,anon;
grant execute on function public.my_contributor_phone_status() to authenticated;

create function private.update_my_contributor_phone(p_phone text) returns void
language plpgsql security definer set search_path='' as $fn$
declare application_id uuid;
begin
 if auth.uid() is null or not (private.is_student_card_verified() or private.is_staff())
  or p_phone is null or p_phone !~ '^[+]923[0-9]{9}$'
 then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,71));
 select id into application_id from private.contributor_applications
 where user_id=auth.uid() order by
 case when status='approved' then 0 else 1 end,created_at desc,id desc limit 1;
 if application_id is null then raise exception 'No contributor application found';end if;
 update private.contributor_applications set phone=p_phone,updated_at=now()
 where id=application_id;
end $fn$;
revoke all on function private.update_my_contributor_phone(text) from public,anon;
grant execute on function private.update_my_contributor_phone(text) to authenticated;
create function public.update_my_contributor_phone(p_phone text) returns void
language sql security invoker set search_path='' as $fn$
 select private.update_my_contributor_phone(p_phone);
$fn$;
revoke all on function public.update_my_contributor_phone(text) from public,anon;
grant execute on function public.update_my_contributor_phone(text) to authenticated;
commit;