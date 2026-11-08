begin;
-- Only a server-held service credential can submit after Turnstile verification.
revoke execute on function public.send_contact_message(text,text,text,text,text,integer) from anon,authenticated;
revoke execute on function private.accept_contact_message(text,text,text,text,text,integer) from anon,authenticated;
revoke usage on schema private from anon;
grant usage on schema private to service_role;
grant execute on function public.send_contact_message(text,text,text,text,text,integer),private.accept_contact_message(text,text,text,text,text,integer) to service_role;
create policy contact_counters_deny_clients on private.contact_rate_limits for all to anon,authenticated using(false) with check(false);
create table private.viewer_rate_limits(bucket text not null,window_start timestamptz not null,requests integer not null,primary key(bucket,window_start));
alter table private.viewer_rate_limits enable row level security;
revoke all on private.viewer_rate_limits from public,anon,authenticated;
grant select,insert,update,delete on private.viewer_rate_limits to service_role;
create policy viewer_counters_deny_clients on private.viewer_rate_limits for all to anon,authenticated using(false) with check(false);
create function public.consume_viewer_budget(p_note_id uuid,p_operation text) returns boolean
language plpgsql volatile security invoker set search_path='' as $$
declare minute_start timestamptz:=date_trunc('minute',now());day_start timestamptz:=date_trunc('day',now());used integer;note_used integer;daily integer;cap integer;
begin
 if p_note_id is null or p_operation not in ('manifest','page') or p_operation is null then return false;end if;
 cap:=case when p_operation='page' then 240 else 60 end;
 perform pg_advisory_xact_lock(74609922);
 delete from private.viewer_rate_limits where window_start<day_start;
 select requests into used from private.viewer_rate_limits where bucket='global:'||p_operation and window_start=minute_start;
 select requests into note_used from private.viewer_rate_limits where bucket=p_note_id::text||':'||p_operation and window_start=minute_start;
 select requests into daily from private.viewer_rate_limits where bucket='daily' and window_start=day_start;
 if coalesce(used,0)>=cap or coalesce(note_used,0)>=cap/2 or coalesce(daily,0)>=5000 then return false;end if;
 insert into private.viewer_rate_limits(bucket,window_start,requests) values('global:'||p_operation,minute_start,1),(p_note_id::text||':'||p_operation,minute_start,1),('daily',day_start,1)
 on conflict(bucket,window_start) do update set requests=private.viewer_rate_limits.requests+1;
 return true;
end;
$$;
revoke all on function public.consume_viewer_budget(uuid,text) from public,anon,authenticated;
grant execute on function public.consume_viewer_budget(uuid,text) to service_role;
commit;
