-- Web Push: account-owned opt-in devices, durable idempotent delivery queue.
-- No published-note broadcasts. VAPID private key and worker token are in Vault.
begin;
create table if not exists private.web_push_subscriptions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique,
 p256dh text not null,
 auth text not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists web_push_subscriptions_by_user on private.web_push_subscriptions(user_id);
alter table private.web_push_subscriptions enable row level security;
revoke all on private.web_push_subscriptions from public,anon,authenticated;

create table if not exists private.web_push_deliveries(
 notification_id uuid not null references private.member_notifications(id) on delete cascade,
 subscription_id uuid not null references private.web_push_subscriptions(id) on delete cascade,
 attempts integer not null default 0,
 state text not null default 'pending' check(state in ('pending','sent','failed')),
 next_attempt_at timestamptz not null default now(),
 claim_until timestamptz,
 created_at timestamptz not null default now(),
 primary key(notification_id,subscription_id)
);
create index if not exists web_push_pending_idx on private.web_push_deliveries(next_attempt_at)
 where state='pending';
alter table private.web_push_deliveries enable row level security;
revoke all on private.web_push_deliveries from public,anon,authenticated;

create table if not exists private.web_push_config(
 singleton boolean primary key default true check(singleton),
 public_key text not null,
 created_at timestamptz not null default now()
);
alter table private.web_push_config enable row level security;
revoke all on private.web_push_config from public,anon,authenticated;

-- Generate the cron authentication secret inside PostgreSQL, never through
-- the code repository or model-visible credentials.
select vault.create_secret(encode(gen_random_bytes(32),'hex'),
  'smiunotes_push_dispatch_token','Internal push delivery auth')
where not exists(select 1 from vault.decrypted_secrets
  where name='smiunotes_push_dispatch_token');

create or replace function public.web_push_public_key()
returns text language sql stable security definer set search_path=''
as $vapid$ select public_key from private.web_push_config where singleton=true $vapid$;
revoke all on function public.web_push_public_key() from public,anon;
grant execute on function public.web_push_public_key() to authenticated;

create or replace function public.register_my_web_push(
 p_endpoint text,p_p256dh text,p_auth text)
returns void language plpgsql security definer set search_path=''
as $$
declare v_host text;
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff())
 then raise insufficient_privilege;end if;
 if p_endpoint is null or length(p_endpoint)>1600 or length(p_endpoint)<35
   or p_endpoint !~ '^https://[^/]+/' or p_endpoint ~ '[[:space:]]'
   or p_p256dh !~ '^[A-Za-z0-9_-]{70,150}$'
   or p_auth !~ '^[A-Za-z0-9_-]{15,50}$' then
   raise exception 'Invalid push subscription';
 end if;
 v_host=lower(split_part(split_part(p_endpoint,'/',3),':',1));
 if not (
   v_host in ('fcm.googleapis.com','fcmregistrations.googleapis.com',
     'updates.push.services.mozilla.com','push.services.mozilla.com',
     'notify.windows.com','wns2-pn1p.notify.windows.com')
   or v_host ~ '(^|[.])push[.]apple[.]com$'
   or v_host ~ '(^|[.])push[.]services[.]mozilla[.]com$'
   or v_host ~ '(^|[.])notify[.]windows[.]com$'
 ) then raise exception 'Unsupported push service';end if;
 if (select count(*) from private.web_push_subscriptions where user_id=auth.uid()) >= 5
   and not exists(select 1 from private.web_push_subscriptions where
     endpoint=p_endpoint and user_id=auth.uid()) then
    raise exception 'Maximum five push devices per student account';
 end if;
 if exists(select 1 from private.web_push_subscriptions where endpoint=p_endpoint
   and user_id<>auth.uid()) then
   -- Prevent taking another member's device subscription.
   raise exception 'This browser is linked to another account. Disable push on that account first';
 end if;
 insert into private.web_push_subscriptions(user_id,endpoint,p256dh,auth)
 values(auth.uid(),p_endpoint,p_p256dh,p_auth)
 on conflict(endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,
 updated_at=now() where private.web_push_subscriptions.user_id=excluded.user_id;
end $$;
revoke all on function public.register_my_web_push(text,text,text) from public,anon;
grant execute on function public.register_my_web_push(text,text,text) to authenticated;

create or replace function public.unregister_my_web_push(p_endpoint text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if auth.uid() is null then raise insufficient_privilege;end if;
 delete from private.web_push_subscriptions
 where user_id=auth.uid() and endpoint=p_endpoint;
end $$;
revoke all on function public.unregister_my_web_push(text) from public,anon;
grant execute on function public.unregister_my_web_push(text) to authenticated;

create or replace function private.queue_member_web_push()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.category='notes' then return new;end if;
 insert into private.web_push_deliveries(notification_id,subscription_id)
 select new.id,s.id from private.web_push_subscriptions s
 where s.user_id=new.user_id on conflict do nothing;
 return new;
exception when others then
 raise warning 'Push queue skipped (%).',sqlstate;
 return new;
end $$;
drop trigger if exists member_enqueue_web_push on private.member_notifications;
create trigger member_enqueue_web_push after insert on private.member_notifications
for each row execute function private.queue_member_web_push();

create or replace function public.web_push_worker_auth(p_token text)
returns boolean language sql stable security definer set search_path=''
as $$
 select exists(select 1 from vault.decrypted_secrets
   where name='smiunotes_push_dispatch_token' and decrypted_secret=p_token
   and length(p_token)>45);
$$;
revoke all on function public.web_push_worker_auth(text) from public,anon,authenticated;
grant execute on function public.web_push_worker_auth(text) to service_role;

-- Keypair is generated by WebCrypto in trusted Edge runtime on first dispatch.
-- Private VAPID key is stored directly in encrypted Vault; never in source or UI.
create or replace function public.web_push_worker_initialize(
 p_public text,p_private text)
returns void language plpgsql security definer set search_path='' as $
begin
 if p_public !~ '^[A-Za-z0-9_-]{80,120}
as $$
 select jsonb_build_object(
  'private_key',(select decrypted_secret from vault.decrypted_secrets where name='smiunotes_vapid_private' limit 1),
  'public_key',(select public_key from private.web_push_config where singleton=true limit 1),
  'subject','mailto:notifications@smiunotes.com');
$$;
revoke all on function public.web_push_worker_config() from public,anon,authenticated;
grant execute on function public.web_push_worker_config() to service_role;

create or replace function public.web_push_claim_batch()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare items jsonb;
begin
 with taken as (
   select q.notification_id,q.subscription_id
   from private.web_push_deliveries q
   where q.state='pending' and q.next_attempt_at<=now()
     and (q.claim_until is null or q.claim_until<now()) and q.attempts<5
   order by q.next_attempt_at
   limit 25 for update skip locked
 ), leased as (
   update private.web_push_deliveries q
   set attempts=q.attempts+1,claim_until=now()+interval '90 seconds'
   from taken t where q.notification_id=t.notification_id
     and q.subscription_id=t.subscription_id
   returning q.notification_id,q.subscription_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'notification_id',n.id,'subscription_id',s.id,
   'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth),
   'title',n.title,'body',n.message,'href',n.href)), '[]'::jsonb)
 into items from leased l
 join private.member_notifications n on n.id=l.notification_id
 join private.web_push_subscriptions s on s.id=l.subscription_id;
 return items;
end $$;
revoke all on function public.web_push_claim_batch() from public,anon,authenticated;
grant execute on function public.web_push_claim_batch() to service_role;

create or replace function public.web_push_complete(
 p_notification uuid,p_subscription uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if p_status='gone' then
   delete from private.web_push_subscriptions where id=p_subscription;
 elsif p_status='sent' then
   update private.web_push_deliveries set state='sent',claim_until=null
   where notification_id=p_notification and subscription_id=p_subscription;
 else
   update private.web_push_deliveries
     set state=case when attempts>=5 then 'failed' else 'pending' end,
       next_attempt_at=now()+make_interval(mins=>least(60, power(2,least(attempts,6))::integer)),
       claim_until=null
     where notification_id=p_notification and subscription_id=p_subscription;
 end if;
end $$;
revoke all on function public.web_push_complete(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.web_push_complete(uuid,uuid,text) to service_role;
commit;
   or p_private !~ '^[A-Za-z0-9_-]{40,60}
as $$
 select jsonb_build_object(
  'private_key',(select decrypted_secret from vault.decrypted_secrets where name='smiunotes_vapid_private' limit 1),
  'public_key',public.web_push_public_key(),
  'subject','mailto:notifications@smiunotes.com');
$$;
revoke all on function public.web_push_worker_config() from public,anon,authenticated;
grant execute on function public.web_push_worker_config() to service_role;

create or replace function public.web_push_claim_batch()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare items jsonb;
begin
 with taken as (
   select q.notification_id,q.subscription_id
   from private.web_push_deliveries q
   where q.state='pending' and q.next_attempt_at<=now()
     and (q.claim_until is null or q.claim_until<now()) and q.attempts<5
   order by q.next_attempt_at
   limit 25 for update skip locked
 ), leased as (
   update private.web_push_deliveries q
   set attempts=q.attempts+1,claim_until=now()+interval '90 seconds'
   from taken t where q.notification_id=t.notification_id
     and q.subscription_id=t.subscription_id
   returning q.notification_id,q.subscription_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'notification_id',n.id,'subscription_id',s.id,
   'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth),
   'title',n.title,'body',n.message,'href',n.href)), '[]'::jsonb)
 into items from leased l
 join private.member_notifications n on n.id=l.notification_id
 join private.web_push_subscriptions s on s.id=l.subscription_id;
 return items;
end $$;
revoke all on function public.web_push_claim_batch() from public,anon,authenticated;
grant execute on function public.web_push_claim_batch() to service_role;

create or replace function public.web_push_complete(
 p_notification uuid,p_subscription uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if p_status='gone' then
   delete from private.web_push_subscriptions where id=p_subscription;
 elsif p_status='sent' then
   update private.web_push_deliveries set state='sent',claim_until=null
   where notification_id=p_notification and subscription_id=p_subscription;
 else
   update private.web_push_deliveries
     set state=case when attempts>=5 then 'failed' else 'pending' end,
       next_attempt_at=now()+make_interval(mins=>least(60, power(2,least(attempts,6))::integer)),
       claim_until=null
     where notification_id=p_notification and subscription_id=p_subscription;
 end if;
end $$;
revoke all on function public.web_push_complete(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.web_push_complete(uuid,uuid,text) to service_role;
commit; then
    raise exception 'Invalid VAPID keypair';
 end if;
 perform pg_advisory_xact_lock(61483210);
 if exists(select 1 from private.web_push_config where singleton=true) then return;end if;
 perform vault.create_secret(p_private,'smiunotes_vapid_private','Encrypted private VAPID signing key');
 insert into private.web_push_config(singleton,public_key) values(true,p_public);
end $;
revoke all on function public.web_push_worker_initialize(text,text) from public,anon,authenticated;
grant execute on function public.web_push_worker_initialize(text,text) to service_role;

create or replace function public.web_push_worker_config()
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object(
  'private_key',(select decrypted_secret from vault.decrypted_secrets where name='smiunotes_vapid_private' limit 1),
  'public_key',public.web_push_public_key(),
  'subject','mailto:notifications@smiunotes.com');
$$;
revoke all on function public.web_push_worker_config() from public,anon,authenticated;
grant execute on function public.web_push_worker_config() to service_role;

create or replace function public.web_push_claim_batch()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare items jsonb;
begin
 with taken as (
   select q.notification_id,q.subscription_id
   from private.web_push_deliveries q
   where q.state='pending' and q.next_attempt_at<=now()
     and (q.claim_until is null or q.claim_until<now()) and q.attempts<5
   order by q.next_attempt_at
   limit 25 for update skip locked
 ), leased as (
   update private.web_push_deliveries q
   set attempts=q.attempts+1,claim_until=now()+interval '90 seconds'
   from taken t where q.notification_id=t.notification_id
     and q.subscription_id=t.subscription_id
   returning q.notification_id,q.subscription_id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'notification_id',n.id,'subscription_id',s.id,
   'endpoint',s.endpoint,'keys',jsonb_build_object('p256dh',s.p256dh,'auth',s.auth),
   'title',n.title,'body',n.message,'href',n.href)), '[]'::jsonb)
 into items from leased l
 join private.member_notifications n on n.id=l.notification_id
 join private.web_push_subscriptions s on s.id=l.subscription_id;
 return items;
end $$;
revoke all on function public.web_push_claim_batch() from public,anon,authenticated;
grant execute on function public.web_push_claim_batch() to service_role;

create or replace function public.web_push_complete(
 p_notification uuid,p_subscription uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if p_status='gone' then
   delete from private.web_push_subscriptions where id=p_subscription;
 elsif p_status='sent' then
   update private.web_push_deliveries set state='sent',claim_until=null
   where notification_id=p_notification and subscription_id=p_subscription;
 else
   update private.web_push_deliveries
     set state=case when attempts>=5 then 'failed' else 'pending' end,
       next_attempt_at=now()+make_interval(mins=>least(60, power(2,least(attempts,6))::integer)),
       claim_until=null
     where notification_id=p_notification and subscription_id=p_subscription;
 end if;
end $$;
revoke all on function public.web_push_complete(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.web_push_complete(uuid,uuid,text) to service_role;
commit;