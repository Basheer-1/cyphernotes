-- Explicit, audited admin correction for mislinked contributor application phone.
-- Never changes Student ID, notes, account, or contributor role.
begin;
create table if not exists private.contributor_phone_unlinks (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references private.contributor_applications(id),
  student_user_id uuid not null references auth.users(id),
  admin_user_id uuid not null references auth.users(id),
  reason text not null check (length(btrim(reason)) between 5 and 500),
  created_at timestamptz not null default now()
);
revoke all on private.contributor_phone_unlinks from public,anon,authenticated;

create or replace function public.admin_unlink_contributor_phone(p_application uuid,p_reason text)
returns void language plpgsql security definer set search_path=''
as $$
declare current_record private.contributor_applications;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_application is null or p_reason is null or length(btrim(p_reason)) not between 5 and 500 then
    raise exception 'Reason must be 5–500 characters';
  end if;
  select * into current_record from private.contributor_applications
    where id=p_application for update;
  if not found then raise exception 'Contributor application not found'; end if;
  if current_record.phone is null then raise exception 'Phone already unlinked'; end if;
  update private.contributor_applications set phone=null,updated_at=now() where id=p_application;
  insert into private.contributor_phone_unlinks(application_id,student_user_id,admin_user_id,reason)
    values(p_application,current_record.user_id,(select auth.uid()),btrim(p_reason));
end;
$$;
revoke all on function public.admin_unlink_contributor_phone(uuid,text) from public,anon;
grant execute on function public.admin_unlink_contributor_phone(uuid,text) to authenticated;
commit;