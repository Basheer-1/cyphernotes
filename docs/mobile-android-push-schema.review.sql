-- M4 Android FCM device registry.
-- Applied and verified ONLY in isolated staging Supabase project crnyufertisulscgvfle,
-- migration name m4_android_push_device_registry (2026-11-21).
-- NOT applied to production; do not enable MOBILE_PUSH_ENABLED until actual FCM,
-- verified-student device/session QA, token rotation and dispatch all pass.
-- No direct FCM-token table access for public/anon/authenticated roles.
begin;

create table if not exists private.mobile_push_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null check (device_id ~ '^[A-Za-z0-9_-]{16,128}$'),
  fcm_token text not null check (
    length(fcm_token) between 30 and 4096 and
    fcm_token ~ '^[A-Za-z0-9:_-]+$'
  ),
  registered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id),
  unique (fcm_token)
);
alter table private.mobile_push_devices enable row level security;
revoke all on private.mobile_push_devices from public, anon, authenticated;

create or replace function private.mobile_push_register(
  p_device_id text, p_fcm_token text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  existing_count integer;
begin
  if (select auth.uid()) is null or not private.is_student() then
    raise insufficient_privilege;
  end if;
  if p_device_id is null or p_device_id !~ '^[A-Za-z0-9_-]{16,128}$'
    or p_fcm_token is null or length(p_fcm_token) not between 30 and 4096
    or p_fcm_token !~ '^[A-Za-z0-9:_-]+$' then
    raise invalid_parameter_value;
  end if;
  -- A high-entropy FCM token must belong to only one account at once.
  -- Token refresh on the same physical device rebinds the device to the
  -- currently authenticated user, never to the previous account.
  perform pg_advisory_xact_lock(hashtext(p_fcm_token)::bigint);
  delete from private.mobile_push_devices
    where fcm_token = p_fcm_token and user_id <> auth.uid();
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text)::bigint);
  select count(*) into existing_count from private.mobile_push_devices
    where user_id = auth.uid() and device_id <> p_device_id;
  if existing_count >= 4 then
    raise insufficient_privilege using message = 'Device limit reached';
  end if;
  insert into private.mobile_push_devices(user_id,device_id,fcm_token)
    values (auth.uid(),p_device_id,p_fcm_token)
    on conflict (user_id,device_id) do update
      set fcm_token=excluded.fcm_token, updated_at=now();
  return true;
end;
$$;

create or replace function private.mobile_push_unregister(
  p_device_id text
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_student() then
    raise insufficient_privilege;
  end if;
  if p_device_id is null or p_device_id !~ '^[A-Za-z0-9_-]{16,128}$' then
    raise invalid_parameter_value;
  end if;
  delete from private.mobile_push_devices
    where user_id=auth.uid() and device_id=p_device_id;
  return true;
end;
$$;

revoke all on function private.mobile_push_register(text,text) from public, anon;
revoke all on function private.mobile_push_unregister(text) from public, anon;
grant execute on function private.mobile_push_register(text,text) to authenticated;
grant execute on function private.mobile_push_unregister(text) to authenticated;

create or replace function public.mobile_push_register(
  p_device_id text,p_fcm_token text
) returns boolean language sql set search_path = ''
as $$ select private.mobile_push_register(p_device_id,p_fcm_token); $$;
create or replace function public.mobile_push_unregister(
  p_device_id text
) returns boolean language sql set search_path = ''
as $$ select private.mobile_push_unregister(p_device_id); $$;

revoke all on function public.mobile_push_register(text,text) from public, anon;
revoke all on function public.mobile_push_unregister(text) from public, anon;
grant execute on function public.mobile_push_register(text,text) to authenticated;
grant execute on function public.mobile_push_unregister(text) to authenticated;

commit;
