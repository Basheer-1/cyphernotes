-- Staging-first Android mobile push delivery queue.
-- Public RPC wrappers require a 256-bit bearer stored in Supabase Vault;
-- never grant direct table access to API roles. No new-notes push.
begin;
create table if not exists private.mobile_push_deliveries (
  id bigint generated always as identity primary key,
  notification_id uuid not null references private.member_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  attempts integer not null default 0 check (attempts between 0 and 20),
  next_attempt_at timestamptz not null default now(),
  claimed_until timestamptz,
  delivered_at timestamptz,
  abandoned_at timestamptz,
  created_at timestamptz not null default now(),
  unique(notification_id,user_id,device_id)
);
create index if not exists mobile_push_ready_idx
 on private.mobile_push_deliveries(next_attempt_at,id)
 where delivered_at is null and abandoned_at is null;
alter table private.mobile_push_deliveries enable row level security;
revoke all on private.mobile_push_deliveries from public,anon,authenticated;
revoke all on sequence private.mobile_push_deliveries_id_seq from public,anon,authenticated;

create or replace function private.queue_member_mobile_push()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.category not in ('verification','account','contributor','admin','updates','community','support') then
   return new;
 end if;
 insert into private.mobile_push_deliveries(notification_id,user_id,device_id)
 select new.id,new.user_id,d.device_id
 from private.mobile_push_devices d where d.user_id=new.user_id
 on conflict do nothing;
 return new;
end;
$$;
drop trigger if exists member_enqueue_mobile_push on private.member_notifications;
create trigger member_enqueue_mobile_push
 after insert on private.member_notifications for each row
 execute function private.queue_member_mobile_push();
revoke all on function private.queue_member_mobile_push() from public,anon,authenticated;

create or replace function private.mobile_push_worker_authorized(p_secret text)
returns boolean language sql stable security definer set search_path=''
as $$
 select p_secret is not null and length(p_secret)=64
  and exists(select 1 from vault.decrypted_secrets
    where name='smiunotes_mobile_dispatch_token' and decrypted_secret=p_secret)
$$;
revoke all on function private.mobile_push_worker_authorized(text) from public,anon,authenticated;

create or replace function private.mobile_push_worker_claim(p_secret text,p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare output jsonb;
begin
 if not private.mobile_push_worker_authorized(p_secret) then raise insufficient_privilege;end if;
 if p_limit is null or p_limit < 1 or p_limit > 20 then raise invalid_parameter_value;end if;
 with picked as (
   select q.id from private.mobile_push_deliveries q
   join private.mobile_push_devices d on d.user_id=q.user_id and d.device_id=q.device_id
   where q.delivered_at is null and q.abandoned_at is null
     and q.next_attempt_at<=now() and (q.claimed_until is null or q.claimed_until<now())
   order by q.id limit p_limit for update of q skip locked
 ), locked as (
   update private.mobile_push_deliveries q
   set claimed_until=now()+interval '90 seconds', attempts=q.attempts+1
   from picked where picked.id=q.id returning q.*
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'deliveryId',q.id,'notificationId',n.id,'token',d.fcm_token,
   'category',n.category,'title',left(n.title,100),
   'body',left(n.message,240)
 )), '[]'::jsonb) into output
 from locked q
 join private.member_notifications n on n.id=q.notification_id and n.user_id=q.user_id
 join private.mobile_push_devices d on d.user_id=q.user_id and d.device_id=q.device_id;
 return output;
end;
$$;
revoke all on function private.mobile_push_worker_claim(text,integer) from public,anon,authenticated;

create or replace function private.mobile_push_worker_complete(
 p_secret text,p_delivery bigint,p_status text,p_token text default null
) returns boolean language plpgsql security definer set search_path=''
as $$
declare affected integer;
begin
 if not private.mobile_push_worker_authorized(p_secret) then raise insufficient_privilege;end if;
 if p_status not in ('sent','retry','gone') then raise invalid_parameter_value;end if;
 if p_status='gone' then
   delete from private.mobile_push_devices d using private.mobile_push_deliveries q
   where q.id=p_delivery and q.user_id=d.user_id and q.device_id=d.device_id
     and d.fcm_token=p_token
     and q.claimed_until>now();
 end if;
 update private.mobile_push_deliveries q
 set claimed_until=null,
   delivered_at=case when p_status='sent' then now() else delivered_at end,
   abandoned_at=case when p_status='gone' or attempts>=6 then now() else abandoned_at end,
   next_attempt_at=case when p_status='retry' and attempts<6
      then now()+make_interval(secs=>least(1800,60*power(2,least(attempts,5))::integer))
      else next_attempt_at end
 where q.id=p_delivery and q.claimed_until>now()
  and q.delivered_at is null and q.abandoned_at is null;
 get diagnostics affected=row_count;
 return affected=1;
end;
$$;
revoke all on function private.mobile_push_worker_complete(text,bigint,text,text) from public,anon,authenticated;

create or replace function public.mobile_push_worker_claim(p_secret text,p_limit integer default 10)
returns jsonb language sql security invoker set search_path=''
as $$ select private.mobile_push_worker_claim(p_secret,p_limit); $$;
create or replace function public.mobile_push_worker_complete(
 p_secret text,p_delivery bigint,p_status text,p_token text default null
) returns boolean language sql security invoker set search_path=''
as $$ select private.mobile_push_worker_complete(p_secret,p_delivery,p_status,p_token); $$;
revoke all on function public.mobile_push_worker_claim(text,integer) from public,authenticated;
revoke all on function public.mobile_push_worker_complete(text,bigint,text,text) from public,authenticated;
grant execute on function public.mobile_push_worker_claim(text,integer) to anon;
grant execute on function public.mobile_push_worker_complete(text,bigint,text,text) to anon;
grant execute on function private.mobile_push_worker_claim(text,integer) to anon;
grant execute on function private.mobile_push_worker_complete(text,bigint,text,text) to anon;
grant execute on function private.mobile_push_worker_authorized(text) to anon;
commit;
