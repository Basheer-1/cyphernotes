-- Explicit, non-bypassable completion state. Existing auth.users passwords
-- cannot establish whether a student intentionally set their password.
begin;
create table if not exists private.student_password_setup (
  user_id uuid primary key references auth.users(id) on delete cascade,
  completed_at timestamptz not null default now()
);
alter table private.student_password_setup enable row level security;
revoke all on private.student_password_setup from public,anon,authenticated;
grant select,insert,update on private.student_password_setup to service_role;

-- Only the Supabase Auth provider changing the actual credential can mark it.
create or replace function private.record_student_password_change()
returns trigger language plpgsql security definer set search_path='' as $body$
begin
  if new.encrypted_password is distinct from old.encrypted_password
     and coalesce(new.encrypted_password,'')<>'' and exists(
       select 1 from private.approved_students d
       where d.auth_user_id=new.id and d.verified_email=lower(new.email)
     ) then
     insert into private.student_password_setup(user_id,completed_at)
     values(new.id,now())
     on conflict(user_id) do update
       set completed_at=excluded.completed_at;
  end if;
  return new;
end $body$;
revoke all on function private.record_student_password_change() from public,anon,authenticated;
drop trigger if exists student_record_password_change on auth.users;
create trigger student_record_password_change
after update of encrypted_password on auth.users
for each row
when (old.encrypted_password is distinct from new.encrypted_password)
execute function private.record_student_password_change();

create or replace function public.student_password_setup_required()
returns boolean language sql stable security definer set search_path='' as $body$
  select exists (
    select 1 from private.approved_students d
    where d.auth_user_id=(select auth.uid()) and d.verified_email is not null
      and not exists (
        select 1 from private.student_password_setup p
        where p.user_id=d.auth_user_id
      )
  );
$body$;
revoke all on function public.student_password_setup_required() from public,anon;
grant execute on function public.student_password_setup_required() to authenticated;
commit;