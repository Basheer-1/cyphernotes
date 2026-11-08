begin;
create table public.contact_messages (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(name) between 1 and 80 and name !~ '[[:cntrl:]]'),
 email text not null check(char_length(email)<=254 and email !~ '[[:cntrl:]]' and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 topic text not null check(topic in ('question','correction','contribution','copyright','privacy','other')),
 message text not null check(char_length(message) between 10 and 4000),
 created_at timestamptz not null default now(),read_at timestamptz
);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from public,anon,authenticated;
grant select,delete on public.contact_messages to authenticated;
grant update(read_at) on public.contact_messages to authenticated;
grant all on public.contact_messages to service_role;
create policy contact_admin_read on public.contact_messages for select to authenticated using((select private.is_admin()));
create policy contact_admin_update on public.contact_messages for update to authenticated using((select private.is_admin())) with check((select private.is_admin()));
create policy contact_admin_delete on public.contact_messages for delete to authenticated using((select private.is_admin()));
create index contact_messages_inbox_idx on public.contact_messages(created_at desc,id);

create table private.contact_rate_limits (
 bucket text not null,window_start timestamptz not null,accepted integer not null check(accepted>=0),
 primary key(bucket,window_start)
);
alter table private.contact_rate_limits enable row level security;
revoke all on private.contact_rate_limits from public,anon,authenticated;

-- This is the only privileged contact writer. All inputs and limits are checked
-- here, so calling the public RPC directly cannot skip the database protections.
create function private.accept_contact_message(p_name text,p_email text,p_topic text,p_message text,p_website text,p_elapsed_ms integer)
returns text language plpgsql security definer set search_path='' as $$
declare hour_start timestamptz:=date_trunc('hour',now());email_bucket text;email_count integer;total_count integer;
begin
 if coalesce(p_website,'')<>'' then return 'sent'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 80 or p_name ~ '[[:cntrl:]]'
   or p_email is null or char_length(p_email)>254 or p_email ~ '[[:cntrl:]]' or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
   or p_topic is null or p_topic not in ('question','correction','contribution','copyright','privacy','other')
   or p_message is null or char_length(btrim(p_message)) not between 10 and 4000
   or p_message ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]'
   or p_elapsed_ms is null or p_elapsed_ms not between 3000 and 86400000 then return 'invalid'; end if;
 -- Serialize the small counter/insert transaction, including across app instances.
 perform pg_advisory_xact_lock(74609921);
 delete from private.contact_rate_limits where window_start<hour_start-interval '1 hour';
 email_bucket:='email:'||md5(lower(btrim(p_email)));
 select accepted into email_count from private.contact_rate_limits where bucket=email_bucket and window_start=hour_start;
 select accepted into total_count from private.contact_rate_limits where bucket='global' and window_start=hour_start;
 if coalesce(email_count,0)>=3 or coalesce(total_count,0)>=60 then return 'rate_limited'; end if;
 insert into private.contact_rate_limits(bucket,window_start,accepted) values(email_bucket,hour_start,1),('global',hour_start,1)
 on conflict(bucket,window_start) do update set accepted=private.contact_rate_limits.accepted+1;
 insert into public.contact_messages(name,email,topic,message) values(btrim(p_name),lower(btrim(p_email)),p_topic,btrim(p_message));
 return 'sent';
end;
$$;
revoke all on function private.accept_contact_message(text,text,text,text,text,integer) from public,anon,authenticated;
-- USAGE resolves only the narrow invoker wrapper's helper. Existing private
-- tables/helpers retain their explicit revokes and are not API-exposed schemas.
grant usage on schema private to anon;
grant execute on function private.accept_contact_message(text,text,text,text,text,integer) to anon,authenticated;
create function public.send_contact_message(p_name text,p_email text,p_topic text,p_message text,p_website text default '',p_elapsed_ms integer default 0)
returns text language sql volatile security invoker set search_path='' as $$
 select private.accept_contact_message(p_name,p_email,p_topic,p_message,p_website,p_elapsed_ms);
$$;
revoke all on function public.send_contact_message(text,text,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.send_contact_message(text,text,text,text,text,integer) to anon,authenticated;
comment on function public.send_contact_message(text,text,text,text,text,integer)
 is 'Public write-only contact capability; validated, throttled and no record IDs or private data returned.';
commit;
