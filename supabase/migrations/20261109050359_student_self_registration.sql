-- Feature-only; review before any hosted migration. Email OTP proves mailbox
-- control, NOT ownership of an unclaimed Student ID. First verified claimant wins.
begin;
alter table private.approved_students
 add column field_code text check(length(field_code)<=64 and field_code !~ '[[:cntrl:]]'),
 add column verified_email text unique check(verified_email=lower(btrim(verified_email)) and length(verified_email)<=254 and verified_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 add column email_verified_at timestamptz,
 add column account_status text not null default 'unclaimed' check(account_status in ('unclaimed','active','suspended')),
 add column claim_generation integer not null default 0,
 add column recovery_email text check(length(recovery_email)<=254 and recovery_email=lower(btrim(recovery_email)) and recovery_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
-- Preserve verified identities from an earlier test installation only. Merely
-- pre-enrolled emails must NOT be relabelled OTP-verified by this migration.
update private.approved_students d set verified_email=d.registered_email,email_verified_at=i.verified_at,
 account_status=case when d.active then 'active' else 'suspended' end
 from private.student_identities i where i.student_id=d.student_id and i.user_id=d.auth_user_id;
update private.approved_students set account_status='suspended' where not active;
alter table private.approved_students add constraint student_verified_pair check((verified_email is null)=(email_verified_at is null));
alter table private.approved_students add constraint student_active_verified check(account_status<>'active' or (verified_email is not null and email_verified_at is not null and auth_user_id is not null));
alter table private.student_challenges add column claim_generation integer not null default 0;
-- Invalidate pre-transition challenges; do not change notes/accounts/files.
update private.student_challenges set consumed=true;
create table private.student_admin_events(id uuid primary key default gen_random_uuid(),student_id text not null references private.approved_students(student_id),actor_id uuid not null references auth.users(id),action text not null,reason text not null check(length(btrim(reason)) between 5 and 500),created_at timestamptz not null default now());
create table private.student_recovery_requests(id uuid primary key default gen_random_uuid(),student_id text references private.approved_students(student_id),contact_email text not null,details text not null check(length(details) between 10 and 2000),status text not null default 'pending' check(status in ('pending','reviewed')),created_at timestamptz not null default now());
alter table private.student_admin_events enable row level security;
alter table private.student_recovery_requests enable row level security;
revoke all on private.student_admin_events,private.student_recovery_requests from public,anon,authenticated;
grant all on private.student_admin_events,private.student_recovery_requests to service_role;

create or replace function private.is_student() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.approved_students d
 join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=d.verified_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 where u.id=(select auth.uid()) and (u.banned_until is null or u.banned_until<=now())
 and d.active and d.account_status='active' and d.email_verified_at is not null
 and g.revoked_at is null and g.expires_at>now() and (a.not_after is null or a.not_after>now())
 and g.session_id::text=(select auth.jwt()->>'session_id'));
$$;

-- Roster import can never set or clear email claims, status or Auth ownership.
create or replace function public.import_approved_students(p_rows jsonb,p_authorization_ref text default null) returns integer
language plpgsql security definer set search_path='' as $$
declare r jsonb; total integer:=0;
begin
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>5000 then raise exception 'Invalid batch'; end if;
 for r in select value from jsonb_array_elements(p_rows) loop
  if coalesce(r->>'registered_email','')<>'' or coalesce(r->>'verified_email','')<>'' then raise exception 'Roster imports cannot bind email'; end if;
  insert into private.approved_students(student_id,student_name,field_code,department,program,semester)
  values(r->>'student_id',r->>'student_name',nullif(r->>'field_code',''),r->>'department',r->>'program',nullif(r->>'semester','')::smallint)
  on conflict(student_id) do update set student_name=excluded.student_name,field_code=excluded.field_code,department=excluded.department,program=excluded.program,semester=excluded.semester,updated_at=now();
  total:=total+1;
 end loop;
 return total;
end $$;
-- Retire the former pre-associated-email provisioning path, including service access.
revoke all on function public.student_provisioning_batch(),public.bind_student_auth(text,uuid),public.begin_student_challenge(text,text) from public,anon,authenticated,service_role;

create function public.begin_student_claim(p_student_id text,p_lookup_key text,p_email text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype; c uuid:=gen_random_uuid(); target text; allowed boolean; daily integer;
begin
 perform pg_advisory_xact_lock(93041920);
 delete from private.student_challenges where created_at<now()-interval '1 day';
 delete from private.student_limits where window_start<date_trunc('day',now())-interval '2 days';
 if not private.student_budget('send:global',60) then return jsonb_build_object('challenge',c);end if;
 -- 200/day leaves headroom under the recommended 300/day free SMTP allowance.
 insert into private.student_limits(key,window_start,hits) values('send:daily',date_trunc('day',now()),1)
 on conflict(key,window_start) do update set hits=private.student_limits.hits+1 returning hits into daily;
 if daily>200 then return jsonb_build_object('challenge',c);end if;
 allowed:=private.student_budget('send:'||p_lookup_key,4);
 if exists(select 1 from private.student_challenges where lookup_key=p_lookup_key and created_at>now()-interval '60 seconds') then allowed:=false;end if;
 select * into d from private.approved_students where student_id=p_student_id and active and account_status<>'suspended';
 -- Existing claims and admin recovery targets always override submitted emails.
 target:=coalesce(d.verified_email,d.recovery_email,nullif(p_email,''));
 if target is null or length(target)>254 or target<>lower(btrim(target)) or target !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then target:=null;end if;
 if d.student_id is null then target:=null;end if;
 if target is not null and (exists(select 1 from private.approved_students where verified_email=target and student_id<>d.student_id)
 or exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=target)) then target:=null;end if;
 if target is not null and not private.student_budget('email:'||md5(target),4) then allowed:=false;end if;
 if allowed then
  update private.student_challenges set consumed=true where lookup_key=p_lookup_key;
  insert into private.student_challenges(id,student_id,lookup_key,registered_email,claim_generation) values(c,d.student_id,p_lookup_key,target,coalesce(d.claim_generation,0));
 end if;
 return jsonb_build_object('challenge',c);
end $$;
-- Delivery targets remain privileged and are rechecked after scheduling/provisioning.
create function public.student_claim_delivery(p_challenge uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('email',c.registered_email,'existing_user',(select id from auth.users where lower(email)=c.registered_email limit 1))
 from private.student_challenges c join private.approved_students d on d.student_id=c.student_id
 where c.id=p_challenge and not c.consumed and c.created_at>now()-interval '5 minutes'
 and d.active and d.account_status<>'suspended' and d.claim_generation=c.claim_generation
 and c.registered_email is not null and coalesce(d.verified_email,d.recovery_email,c.registered_email)=c.registered_email
 and not exists(select 1 from private.approved_students x where x.verified_email=c.registered_email and x.student_id<>d.student_id)
 and not exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=c.registered_email);
$$;
create or replace function public.attempt_student_challenge(p_challenge uuid) returns text language plpgsql security definer set search_path='' as $$
declare c private.student_challenges%rowtype;
begin
 perform pg_advisory_xact_lock(93041920);
 if not private.student_budget('verify:global',600) then return null;end if;
 select * into c from private.student_challenges where id=p_challenge for update;
 if not found or c.consumed or c.created_at<now()-interval '5 minutes' or c.attempts>=6 then return null;end if;
 update private.student_challenges set attempts=attempts+1 where id=p_challenge;
 if not private.student_budget('verify:'||c.lookup_key,20) or public.student_claim_delivery(p_challenge) is null then return null;end if;
 return c.registered_email;
end $$;
create or replace function public.complete_student_challenge(p_challenge uuid,p_user_id uuid,p_session_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare c private.student_challenges%rowtype;d private.approved_students%rowtype;first_claim boolean;
begin
 select * into c from private.student_challenges where id=p_challenge;
 if not found or c.consumed or c.attempts<1 or c.attempts>6 or c.created_at<now()-interval '5 minutes' then return false;end if;
 -- Serializes competing verified claimants for the same ID. No read-then-write race.
 select * into d from private.approved_students where student_id=c.student_id for update;
 -- Match admin lock order: directory before challenge, preventing reset/complete deadlocks.
 select * into c from private.student_challenges where id=p_challenge for update;
 if not found or c.consumed or c.attempts<1 or c.attempts>6 or c.created_at<now()-interval '5 minutes' then return false;end if;
 if d.student_id is null or not d.active or d.account_status='suspended' or d.claim_generation<>c.claim_generation
 or c.registered_email is null or coalesce(d.verified_email,d.recovery_email,c.registered_email)<>c.registered_email
 or (d.auth_user_id is not null and d.verified_email is not null and d.auth_user_id<>p_user_id) then return false;end if;
 if exists(select 1 from public.staff_members where user_id=p_user_id) then return false;end if;
 if not exists(select 1 from auth.users u join auth.sessions s on s.user_id=u.id and s.id=p_session_id
 where u.id=p_user_id and lower(u.email)=c.registered_email and (u.banned_until is null or u.banned_until<=now()) and(s.not_after is null or s.not_after>now())) then return false;end if;
 first_claim:=d.verified_email is null;
 insert into private.student_identities(user_id,student_id) values(p_user_id,d.student_id)
 on conflict(user_id) do update set verified_at=now() where private.student_identities.student_id=excluded.student_id;
 if not found then return false;end if;
 update private.approved_students set verified_email=c.registered_email,email_verified_at=coalesce(email_verified_at,now()),auth_user_id=p_user_id,
 account_status='active',recovery_email=null,claim_generation=claim_generation+case when first_claim then 1 else 0 end,updated_at=now()
 where student_id=d.student_id;
 insert into private.student_sessions(session_id,user_id) values(p_session_id,p_user_id);
 update private.student_challenges set consumed=true where id=p_challenge;
 return true;
exception when unique_violation then return false; -- Roll back all identity/directory/grant writes in this call.
end $$;

create function public.request_student_recovery(p_student_id text,p_email text,p_details text,p_lookup_key text) returns void language plpgsql security definer set search_path='' as $$
declare target text;
begin
 perform pg_advisory_xact_lock(93041920);
 delete from private.student_limits where window_start<date_trunc('day',now())-interval '2 days';
 if length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(p_details) not between 10 and 2000 or p_details ~ '[[:cntrl:]]' then return;end if;
 if not private.student_budget('recovery:global',20) then return;end if;
 if not private.student_budget('recovery:'||p_lookup_key,2) or not private.student_budget('recovery-email:'||md5(p_email),3) then return;end if;
 select student_id into target from private.approved_students where student_id=p_student_id;
 -- Unknown IDs consume the same limits but do not create a fake directory record.
 if target is not null then insert into private.student_recovery_requests(student_id,contact_email,details) values(target,p_email,p_details);end if;
end $$;

create function public.admin_student_status(p_student_id text) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return (select jsonb_build_object('student_id',student_id,'student_name',student_name,'field_code',field_code,'verified_email',verified_email,'email_verified_at',email_verified_at,'account_status',account_status,'claim_generation',claim_generation,'recovery_pending',recovery_email is not null) from private.approved_students where student_id=p_student_id);
end $$;
create function public.admin_student_recovery_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(x) from(select id,student_id,contact_email,details,created_at from private.student_recovery_requests where status='pending' order by created_at limit 50)x),'[]'::jsonb);
end $$;
create function public.admin_manage_student(p_student_id text,p_operation text,p_reason text,p_expected_generation integer,p_recovery_email text default null) returns void language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 or p_reason ~ '[[:cntrl:]]' then raise exception 'A review reason is required';end if;
 select * into d from private.approved_students where student_id=p_student_id for update;
 if not found or d.claim_generation is distinct from p_expected_generation then raise exception 'Record changed; reload before retrying';end if;
 if p_operation is null or p_operation not in ('suspend','reactivate','reset','recover') then raise exception 'Invalid operation';end if;
 if p_operation='reactivate' and d.verified_email is null and d.recovery_email is null then raise exception 'Set an approved recovery target before reactivation';end if;
 if p_operation='recover' and (p_recovery_email is null or length(p_recovery_email)>254 or p_recovery_email<>lower(btrim(p_recovery_email)) or p_recovery_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') then raise exception 'Valid recovery email required';end if;
 if p_operation='recover' and (exists(select 1 from private.approved_students where verified_email=p_recovery_email and student_id<>d.student_id)
 or exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=p_recovery_email)) then raise exception 'Recovery target unavailable';end if;
 update private.student_sessions set revoked_at=now() where user_id=d.auth_user_id;
 update private.student_challenges set consumed=true where student_id=d.student_id;
 if p_operation in ('reset','recover') then
  delete from private.student_identities where student_id=d.student_id;
  update private.approved_students set verified_email=null,email_verified_at=null,auth_user_id=null,registered_email=null,authorization_ref=null,
   recovery_email=case when p_operation='recover' then p_recovery_email end,
   active=p_operation='recover',account_status=case when p_operation='recover' then 'unclaimed' else 'suspended' end where student_id=d.student_id;
 elsif p_operation='suspend' then update private.approved_students set active=false,account_status='suspended' where student_id=d.student_id;
 else update private.approved_students set active=true,account_status=case when verified_email is not null then 'active' else 'unclaimed' end where student_id=d.student_id;end if;
 update private.approved_students set claim_generation=claim_generation+1,updated_at=now() where student_id=d.student_id;
 insert into private.student_admin_events(student_id,actor_id,action,reason) values(d.student_id,auth.uid(),p_operation,p_reason);
end $$;
create function public.admin_review_student_recovery(p_request_id uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare target text;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 then raise exception 'Review reason required';end if;
 update private.student_recovery_requests set status='reviewed' where id=p_request_id and status='pending' returning student_id into target;
 if target is null then raise exception 'Request unavailable';end if;
 insert into private.student_admin_events(student_id,actor_id,action,reason) values(target,auth.uid(),'review_request',p_reason);
end $$;
revoke all on function public.begin_student_claim(text,text,text),public.student_claim_delivery(uuid),public.request_student_recovery(text,text,text,text) from public,anon,authenticated;
grant execute on function public.begin_student_claim(text,text,text),public.student_claim_delivery(uuid),public.request_student_recovery(text,text,text,text) to service_role;
revoke all on function public.admin_student_status(text),public.admin_student_recovery_queue(),public.admin_manage_student(text,text,text,integer,text),public.admin_review_student_recovery(uuid,text) from public,anon;
grant execute on function public.admin_student_status(text),public.admin_student_recovery_queue(),public.admin_manage_student(text,text,text,integer,text),public.admin_review_student_recovery(uuid,text) to authenticated;
commit;
