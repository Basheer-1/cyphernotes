begin;

-- Separate institutional administrator credentials from the university student roster.
create table private.admin_login_ids (
  login_id text primary key check (login_id ~ '^COUNCIL-ADMIN-0[12]$'),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.admin_login_ids enable row level security;
revoke all on private.admin_login_ids from public,anon,authenticated;
grant all on private.admin_login_ids to service_role;

create or replace function public.resolve_council_admin_login(
  p_login_id text,p_lookup_key text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb;
begin
  if p_login_id not in ('COUNCIL-ADMIN-01','COUNCIL-ADMIN-02')
     or p_lookup_key !~ '^[0-9a-f]{64}$' then return null; end if;
  if not private.student_budget('council-login:global',100)
     or not private.student_budget('council-login:'||p_lookup_key,12) then return null; end if;
  select jsonb_build_object('email',u.email,'user_id',u.id) into result
  from private.admin_login_ids a
  join auth.users u on u.id=a.user_id
  join public.staff_members m on m.user_id=u.id and m.role='admin' and m.source='legacy'
  where a.login_id=p_login_id
    and u.email=lower(p_login_id)||'@accounts.smiunotes.com'
    and (u.banned_until is null or u.banned_until<=now());
  return result;
end $fn$;
revoke all on function public.resolve_council_admin_login(text,text) from public,authenticated;
grant execute on function public.resolve_council_admin_login(text,text) to anon;

-- A logged-in, active administrator can request one-time provisioning.
create or replace function public.can_provision_council_admin()
returns boolean language sql stable security definer set search_path='' as $fn$
 select private.is_admin();
$fn$;
revoke all on function public.can_provision_council_admin() from public,anon;
grant execute on function public.can_provision_council_admin() to authenticated;

-- Only trusted service-role account provisioning may assign the Council role.
create or replace function public.provision_council_admin(p_login_id text,p_user_id uuid)
returns boolean language plpgsql security definer set search_path='' as $fn$
begin
  if auth.role()<>'service_role' then raise insufficient_privilege; end if;
  if p_login_id not in ('COUNCIL-ADMIN-01','COUNCIL-ADMIN-02') then return false; end if;
  if not exists(select 1 from auth.users
    where id=p_user_id and lower(email)=lower(p_login_id)||'@accounts.smiunotes.com')
    then return false; end if;
  if exists(select 1 from private.admin_login_ids where login_id=p_login_id) then return false; end if;
  insert into public.staff_members(user_id,role,source)
    values(p_user_id,'admin','legacy');
  insert into private.admin_login_ids(login_id,user_id) values(p_login_id,p_user_id);
  return true;
end $fn$;
revoke all on function public.provision_council_admin(text,uuid) from public,anon,authenticated;
grant execute on function public.provision_council_admin(text,uuid) to service_role;

-- Limit actual Auth sessions, not cosmetic device rows. Serialize concurrent
-- logins by user to prevent two fifth-device requests racing each other.
create or replace function private.limit_user_sessions_to_four()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
  perform pg_advisory_xact_lock(742019,hashtext(new.user_id::text));
  if (select count(*) from auth.sessions s where s.user_id=new.user_id
    and (s.not_after is null or s.not_after>now()))>=4 then
    raise check_violation using message='Maximum four devices reached. Sign out of an existing device.';
  end if;
  return new;
end $fn$;
revoke all on function private.limit_user_sessions_to_four() from public,anon,authenticated;
drop trigger if exists enforce_four_sessions on auth.sessions;
create trigger enforce_four_sessions before insert on auth.sessions
for each row execute function private.limit_user_sessions_to_four();

-- User-controlled nicknames are tied to a specific Auth session, so
-- removing a device also deletes the nickname.
create table private.user_device_nicknames (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null check (length(btrim(nickname)) between 2 and 60)
);
alter table private.user_device_nicknames enable row level security;
revoke all on private.user_device_nicknames from public,anon,authenticated;

create or replace function public.rename_my_device(p_session_id uuid,p_nickname text)
returns boolean language plpgsql security definer set search_path='' as $fn$
begin
  if auth.uid() is null or p_nickname is null
     or length(btrim(p_nickname)) not between 2 and 60
     or p_nickname ~ '[[:cntrl:]]' then return false; end if;
  if not exists(select 1 from auth.sessions where id=p_session_id and user_id=auth.uid())
    then return false; end if;
  insert into private.user_device_nicknames(session_id,user_id,nickname)
  values (p_session_id,auth.uid(),btrim(p_nickname))
  on conflict(session_id) do update set nickname=excluded.nickname
    where private.user_device_nicknames.user_id=auth.uid();
  return true;
end $fn$;
revoke all on function public.rename_my_device(uuid,text) from public,anon;
grant execute on function public.rename_my_device(uuid,text) to authenticated;

-- Only the account owner can view their own Auth device sessions.
create or replace function public.my_active_devices()
returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',s.id,'user_agent',left(coalesce(s.user_agent,''),500),
  'nickname',d.nickname,
  'created_at',s.created_at,'last_seen',coalesce(s.updated_at,s.created_at),
  'current',s.id::text=(auth.jwt()->>'session_id')
 ) order by s.created_at desc),'[]'::jsonb)
 from auth.sessions s
 left join private.user_device_nicknames d on d.session_id=s.id and d.user_id=s.user_id
 where s.user_id=auth.uid() and (s.not_after is null or s.not_after>now());
$fn$;
revoke all on function public.my_active_devices() from public,anon;
grant execute on function public.my_active_devices() to authenticated;

-- Revoking another device destroys its Auth session and refresh tokens,
-- and immediately invalidates our student reader grant.
create or replace function public.remove_my_device(p_session_id uuid)
returns boolean language plpgsql security definer set search_path='' as $fn$
declare current_session uuid;
begin
  if auth.uid() is null then raise insufficient_privilege;end if;
  current_session:=nullif(auth.jwt()->>'session_id','')::uuid;
  if p_session_id=current_session then return false;end if;
  update private.student_sessions set revoked_at=now()
    where session_id=p_session_id and user_id=auth.uid();
  delete from auth.sessions where id=p_session_id and user_id=auth.uid();
  return found;
end $fn$;
revoke all on function public.remove_my_device(uuid) from public,anon;
grant execute on function public.remove_my_device(uuid) to authenticated;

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