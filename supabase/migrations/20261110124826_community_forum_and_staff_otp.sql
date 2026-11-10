-- Additive community tables and an explicitly prepared, OTP-proven staff binding.
-- No real identities/emails/UUIDs belong in this migration.
begin;
alter table public.staff_members drop constraint staff_members_source_check;
alter table public.staff_members drop constraint student_members_contributor_only;
alter table public.staff_members add constraint staff_members_source_check check(source in ('legacy','student','student_admin'));
alter table public.staff_members add constraint student_members_role_check check(source='legacy' or (source='student' and role='contributor') or (source='student_admin' and role='admin'));
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_members where user_id=auth.uid() and role='admin' and (source='legacy' or private.is_student()));
$$;
create table private.staff_student_links(
 user_id uuid primary key references auth.users(id),student_id text not null unique references private.approved_students(student_id),
 intended_email text not null,previous_user_id uuid,previous_verified_email text,prepared_at timestamptz not null default now(),completed_at timestamptz
);
alter table private.staff_student_links enable row level security;
revoke all on private.staff_student_links from public,anon,authenticated;
grant all on private.staff_student_links to service_role;
create function private.pending_staff_link(p_user uuid,p_student text,p_email text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.staff_student_links l join private.approved_students d on d.student_id=l.student_id join auth.users u on u.id=l.user_id join public.staff_members m on m.user_id=u.id
 where l.user_id=p_user and l.student_id=p_student and l.intended_email=p_email and lower(u.email)=p_email and d.recovery_email=p_email and d.verified_email is null and l.completed_at is null and m.role='admin' and m.source='legacy');
$$;
revoke all on function private.pending_staff_link(uuid,text,text) from public,anon,authenticated;
-- Trusted operator only. The destination is read from the existing Auth account.
-- A native OTP must still be verified before the binding/admin session is activated.
create function public.operator_prepare_staff_student_link(p_student_id text,p_staff_user uuid,p_expected_email text,p_expected_generation integer) returns void language plpgsql security definer set search_path='' as $$
declare d private.approved_students;target text;
begin
 perform pg_advisory_xact_lock(93041920);
 select * into d from private.approved_students where student_id=p_student_id for update;
 if not found or d.verified_email is distinct from p_expected_email or d.claim_generation is distinct from p_expected_generation then raise exception 'Binding changed; inspect before retrying';end if;
 select lower(u.email) into target from auth.users u join public.staff_members m on m.user_id=u.id where u.id=p_staff_user and m.role='admin' and m.source='legacy' and (u.banned_until is null or u.banned_until<=now());
 if target is null or exists(select 1 from private.approved_students where student_id<>p_student_id and (auth_user_id=p_staff_user or verified_email=target or recovery_email=target)) or exists(select 1 from private.student_identities where user_id=p_staff_user) then raise exception 'Destination unavailable';end if;
 insert into private.staff_student_links(user_id,student_id,intended_email,previous_user_id,previous_verified_email) values(p_staff_user,p_student_id,target,d.auth_user_id,d.verified_email);
 update private.student_sessions set revoked_at=now() where user_id=d.auth_user_id;
 update private.student_challenges set consumed=true where student_id=d.student_id;
 delete from private.student_identities where student_id=d.student_id and user_id=d.auth_user_id;
 update private.approved_students set auth_user_id=null,verified_email=null,email_verified_at=null,registered_email=null,authorization_ref=null,recovery_email=target,active=true,account_status='unclaimed',claim_generation=claim_generation+1,updated_at=now() where student_id=d.student_id;
 insert into private.student_admin_events(student_id,actor_id,action,reason) values(d.student_id,p_staff_user,'prepare_staff_otp_link','Owner-requested email replacement; requires native OTP at the existing administrator mailbox');
end$$;
revoke all on function public.operator_prepare_staff_student_link(text,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.operator_prepare_staff_student_link(text,uuid,text,integer) to service_role;

create or replace function public.begin_student_claim(p_student_id text,p_lookup_key text,p_email text default null) returns jsonb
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
 or exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=target and not (private.pending_staff_link(u.id,d.student_id,target) or m.source in ('student','student_admin') and u.id=d.auth_user_id and d.verified_email=target and exists(select 1 from private.student_identities i where i.user_id=u.id and i.student_id=d.student_id)))) then target:=null;end if;
 if target is not null and not private.student_budget('email:'||md5(target),4) then allowed:=false;end if;
 if allowed then
  update private.student_challenges set consumed=true where lookup_key=p_lookup_key;
  insert into private.student_challenges(id,student_id,lookup_key,registered_email,claim_generation) values(c,d.student_id,p_lookup_key,target,coalesce(d.claim_generation,0));
 end if;
 return jsonb_build_object('challenge',c);
end $$;


create or replace function public.student_claim_delivery(p_challenge uuid) returns jsonb language sql security definer set search_path='' as $$
 select jsonb_build_object('email',c.registered_email,'existing_user',(select id from auth.users where lower(email)=c.registered_email limit 1))
 from private.student_challenges c join private.approved_students d on d.student_id=c.student_id
 where c.id=p_challenge and not c.consumed and c.created_at>now()-interval '5 minutes'
 and d.active and d.account_status<>'suspended' and d.claim_generation=c.claim_generation
 and c.registered_email is not null and coalesce(d.verified_email,d.recovery_email,c.registered_email)=c.registered_email
 and not exists(select 1 from private.approved_students x where x.verified_email=c.registered_email and x.student_id<>d.student_id)
 and not exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=c.registered_email and not (private.pending_staff_link(u.id,d.student_id,c.registered_email) or m.source in ('student','student_admin') and u.id=d.auth_user_id and d.verified_email=c.registered_email and exists(select 1 from private.student_identities i where i.user_id=u.id and i.student_id=d.student_id)));
$$;


create or replace function public.complete_student_challenge(p_challenge uuid,p_user_id uuid,p_session_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare c private.student_challenges%rowtype;d private.approved_students%rowtype;first_claim boolean;staff_link boolean;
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
 staff_link:=private.pending_staff_link(p_user_id,d.student_id,c.registered_email);
 if exists(select 1 from public.staff_members where user_id=p_user_id and not (staff_link or source in ('student','student_admin') and p_user_id=d.auth_user_id and d.verified_email=c.registered_email and exists(select 1 from private.student_identities i where i.user_id=p_user_id and i.student_id=d.student_id))) then return false;end if;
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
 if staff_link then
 update public.staff_members set source='student_admin' where user_id=p_user_id and role='admin';
 update private.staff_student_links set completed_at=now() where user_id=p_user_id and student_id=d.student_id and completed_at is null;
 end if;
 return true;
exception when unique_violation then return false; -- Roll back all identity/directory/grant writes in this call.
end $$;



create table private.forum_threads(
 id uuid primary key default gen_random_uuid(),author_id uuid not null references auth.users(id),author_name text not null,
 title text not null check(length(btrim(title)) between 3 and 160 and title !~ '[[:cntrl:]]'),
 body text not null check(length(btrim(body)) between 10 and 6000),category text not null check(category in ('questions','study','announcements')),
 pinned boolean not null default false,locked boolean not null default false,deleted_at timestamptz,
 created_at timestamptz not null default now()
);
create index forum_thread_feed on private.forum_threads(pinned desc,created_at desc,id) where deleted_at is null;
create table private.forum_replies(
 id uuid primary key default gen_random_uuid(),thread_id uuid not null references private.forum_threads(id),author_id uuid not null references auth.users(id),author_name text not null,
 body text not null check(length(btrim(body)) between 1 and 3000),deleted_at timestamptz,created_at timestamptz not null default now()
);
create index forum_reply_thread on private.forum_replies(thread_id,created_at,id);
create index forum_thread_author on private.forum_threads(author_id) where deleted_at is null;
create index forum_reply_author on private.forum_replies(author_id,thread_id) where deleted_at is null;
create table private.forum_restrictions(user_id uuid primary key references auth.users(id),active boolean not null default true,until_at timestamptz,reason text not null,actor_id uuid not null references auth.users(id));
create table private.forum_activity(user_id uuid primary key references auth.users(id),last_post_at timestamptz not null default now());
create table private.forum_events(id uuid primary key default gen_random_uuid(),actor_id uuid not null references auth.users(id),action text not null,target_id uuid,reason text not null,created_at timestamptz not null default now());
alter table private.forum_threads enable row level security;
alter table private.forum_replies enable row level security;
alter table private.forum_restrictions enable row level security;
alter table private.forum_activity enable row level security;
alter table private.forum_events enable row level security;
revoke all on private.forum_threads,private.forum_replies,private.forum_restrictions,private.forum_activity,private.forum_events from public,anon,authenticated;
grant all on private.forum_threads,private.forum_replies,private.forum_restrictions,private.forum_activity,private.forum_events to service_role;
create function private.forum_can_post() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.can_read_education() and not exists(select 1 from private.forum_restrictions where user_id=auth.uid() and active and (until_at is null or until_at>now()));
$$;
create function private.forum_status() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 return jsonb_build_object('can_post',private.forum_can_post(),'is_admin',private.is_admin(),'restriction',(select jsonb_build_object('until',until_at,'reason',reason) from private.forum_restrictions where user_id=auth.uid() and active and (until_at is null or until_at>now())));
end$$;
create function private.forum_author_name() returns text language sql stable security definer set search_path='' as $$
 select coalesce((select student_name from private.approved_students where auth_user_id=auth.uid() and private.is_student()),case when private.is_admin() then 'Administrator' else 'Contributor' end);
$$;
create function private.forum_post(p_title text,p_body text,p_category text,p_thread uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid:=gen_random_uuid();t private.forum_threads;
begin
 if not private.forum_can_post() then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,72));
 if not private.forum_can_post() then raise insufficient_privilege;end if;
 if p_body is null or p_body ~ '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]' then raise exception 'Invalid message';end if;
 if exists(select 1 from private.forum_activity where user_id=auth.uid() and last_post_at>now()-interval '10 seconds') then raise exception 'Wait ten seconds between posts';end if;
 insert into private.member_profiles(user_id) values(auth.uid()) on conflict do nothing;
 if p_thread is null then
  if p_title is null or length(btrim(p_title)) not between 3 and 160 or p_category is null or p_category not in ('questions','study','announcements') or length(btrim(p_body)) not between 10 and 6000 then raise exception 'Invalid discussion';end if;
  if p_category='announcements' and not private.is_admin() then raise insufficient_privilege;end if;
  if not private.student_budget('forum-thread:'||auth.uid()::text,3) then raise exception 'Three discussions per hour allowed';end if;
  insert into private.forum_threads(id,author_id,author_name,title,body,category) values(result,auth.uid(),private.forum_author_name(),btrim(p_title),btrim(p_body),p_category);
 else
  select * into t from private.forum_threads where id=p_thread for update;
  if not found or t.deleted_at is not null or t.locked then raise exception 'Discussion is closed';end if;
  if length(btrim(p_body)) not between 1 and 3000 then raise exception 'Invalid reply';end if;
  if not private.student_budget('forum-reply:'||auth.uid()::text,20) then raise exception 'Twenty replies per hour allowed';end if;
  insert into private.forum_replies(id,thread_id,author_id,author_name,body) values(result,t.id,auth.uid(),private.forum_author_name(),btrim(p_body));
 end if;
 insert into private.forum_activity(user_id) values(auth.uid()) on conflict(user_id) do update set last_post_at=now();
 return result;
end$$;
create function private.forum_list(p_query text default '',p_category text default '',p_page integer default 1,p_archive boolean default false) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() or (p_archive and not private.is_admin()) then raise insufficient_privilege;end if;
 if p_query is null or length(p_query)>100 or p_category is null or p_category not in ('','questions','study','announcements') or p_page is null or p_page not between 1 and 10000 or p_archive is null then raise exception 'Invalid filters';end if;
 return coalesce((select jsonb_agg(x) from(select t.id,t.title,left(t.body,180) as preview,t.category,t.author_name,p.id as author_profile_id,case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end as avatar_version,t.pinned,t.locked,t.created_at,(t.deleted_at is not null) as hidden,(select count(*) from private.forum_replies r where r.thread_id=t.id and r.deleted_at is null) as replies
 from private.forum_threads t left join private.member_profiles p on p.user_id=t.author_id where (t.deleted_at is not null)=p_archive and (p_category='' or t.category=p_category) and (p_query='' or strpos(lower(t.title||' '||t.body),lower(btrim(p_query)))>0)
 order by t.pinned desc,t.created_at desc,t.id limit 25 offset (p_page-1)*24)x),'[]');
end$$;
create function private.forum_thread(p_id uuid,p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t private.forum_threads;parent jsonb;
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page';end if;
 select * into t from private.forum_threads where id=p_id and (deleted_at is null or private.is_admin());
 if not found then return null;end if;
 select jsonb_build_object('id',t.id,'title',t.title,'body',t.body,'category',t.category,'author_name',t.author_name,'author_profile_id',p.id,'avatar_version',case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end,'pinned',t.pinned,'locked',t.locked,'hidden',t.deleted_at is not null,'created_at',t.created_at,'own',t.author_id=auth.uid()) into parent from private.member_profiles p where p.user_id=t.author_id;
 return jsonb_build_object('thread',parent,'replies',coalesce((select jsonb_agg(x) from(select r.id,r.body,r.author_name,p.id as author_profile_id,case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end as avatar_version,r.created_at,r.deleted_at is not null as hidden,r.author_id=auth.uid() as own from private.forum_replies r left join private.member_profiles p on p.user_id=r.author_id where r.thread_id=t.id and (r.deleted_at is null or private.is_admin()) order by r.created_at,r.id limit 26 offset (p_page-1)*25)x),'[]'));
end$$;
create function private.forum_remove_own(p_id uuid,p_reply boolean default false) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.forum_can_post() then raise insufficient_privilege;end if;
 if p_reply then
  update private.forum_replies r set deleted_at=now() where r.id=p_id and r.author_id=auth.uid() and r.deleted_at is null and exists(select 1 from private.forum_threads t where t.id=r.thread_id and not t.locked and t.deleted_at is null);
 else
  update private.forum_threads t set deleted_at=now() where id=p_id and author_id=auth.uid() and not locked and deleted_at is null and not exists(select 1 from private.forum_replies r where r.thread_id=t.id and r.deleted_at is null);
 end if;
 if not found then raise exception 'Cannot remove this post; contact a moderator';end if;
end$$;
create function private.forum_moderate(p_action text,p_target uuid,p_reason text,p_minutes integer default 60) returns void language plpgsql security definer set search_path='' as $$
declare target_user uuid;
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 or p_reason ~ '[[:cntrl:]]' then raise exception 'Add a reason (5–500 characters)';end if;
 if p_action in ('ban','timeout','unban') then
  select user_id into target_user from private.member_profiles where id=p_target;
  if target_user is null or exists(select 1 from public.staff_members where user_id=target_user and role='admin') then raise exception 'This account cannot be restricted here';end if;
  perform pg_advisory_xact_lock(hashtextextended(target_user::text,72));
  if p_action='timeout' and (p_minutes is null or p_minutes not in (15,60,1440,10080)) then raise exception 'Invalid timeout';end if;
  insert into private.forum_restrictions(user_id,active,until_at,reason,actor_id) values(target_user,p_action<>'unban',case when p_action='timeout' then now()+make_interval(mins=>p_minutes) end,btrim(p_reason),auth.uid()) on conflict(user_id) do update set active=excluded.active,until_at=excluded.until_at,reason=excluded.reason,actor_id=excluded.actor_id;
 elsif p_action='clear' then
  update private.forum_threads set deleted_at=now() where deleted_at is null;
 elsif p_action in ('pin','unpin','lock','unlock','hide_thread','restore_thread') then
  update private.forum_threads set pinned=case when p_action in ('pin','unpin') then p_action='pin' else pinned end,locked=case when p_action in ('lock','unlock') then p_action='lock' else locked end,deleted_at=case when p_action='hide_thread' then now() when p_action='restore_thread' then null else deleted_at end where id=p_target;
  if not found then raise exception 'Discussion unavailable';end if;
 elsif p_action in ('hide_reply','restore_reply') then
  update private.forum_replies set deleted_at=case when p_action='hide_reply' then now() else null end where id=p_target;
  if not found then raise exception 'Reply unavailable';end if;
 else raise exception 'Invalid moderation action';end if;
 insert into private.forum_events(actor_id,action,target_id,reason) values(auth.uid(),p_action,p_target,btrim(p_reason));
end$$;
create function private.forum_admin_queue() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 return jsonb_build_object('restrictions',coalesce((select jsonb_agg(x) from(select p.id as profile_id,coalesce(d.student_name,'Member') as name,r.reason,r.until_at from private.forum_restrictions r join private.member_profiles p on p.user_id=r.user_id left join private.approved_students d on d.auth_user_id=r.user_id where r.active and (r.until_at is null or r.until_at>now()) order by r.until_at nulls first,p.id limit 100)x),'[]'),'events',coalesce((select jsonb_agg(x) from(select action,reason,created_at from private.forum_events order by created_at desc,id limit 50)x),'[]'));
end$$;
-- Public avatar visibility expands only to authors of currently visible forum posts.
create or replace function private.can_read_avatar(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.can_read_education() and exists(select 1 from private.member_profiles p where p.avatar_path=p_path and (p.user_id=auth.uid() or exists(select 1 from private.contributor_public c where c.id=p.id) or exists(select 1 from private.forum_threads t where t.author_id=p.user_id and t.deleted_at is null) or exists(select 1 from private.forum_replies r join private.forum_threads t on t.id=r.thread_id where r.author_id=p.user_id and r.deleted_at is null and t.deleted_at is null)));
$$;
create or replace function private.avatar_location(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 return (select avatar_path from private.member_profiles p where p.id=p_id and private.can_read_avatar(p.avatar_path));
end$$;

revoke all on function private.forum_status() from public,anon;
grant execute on function private.forum_status() to authenticated;
create function public.forum_status() returns jsonb language sql security invoker set search_path='' as $$select private.forum_status()$$;
revoke all on function public.forum_status() from public,anon;
grant execute on function public.forum_status() to authenticated;

revoke all on function private.forum_post(text,text,text,uuid) from public,anon;
grant execute on function private.forum_post(text,text,text,uuid) to authenticated;
create function public.forum_post(p_title text,p_body text,p_category text,p_thread uuid default null) returns uuid language sql security invoker set search_path='' as $$select private.forum_post(p_title,p_body,p_category,p_thread)$$;
revoke all on function public.forum_post(text,text,text,uuid) from public,anon;
grant execute on function public.forum_post(text,text,text,uuid) to authenticated;

revoke all on function private.forum_list(text,text,integer,boolean) from public,anon;
grant execute on function private.forum_list(text,text,integer,boolean) to authenticated;
create function public.forum_list(p_query text default '',p_category text default '',p_page integer default 1,p_archive boolean default false) returns jsonb language sql security invoker set search_path='' as $$select private.forum_list(p_query,p_category,p_page,p_archive)$$;
revoke all on function public.forum_list(text,text,integer,boolean) from public,anon;
grant execute on function public.forum_list(text,text,integer,boolean) to authenticated;

revoke all on function private.forum_thread(uuid,integer) from public,anon;
grant execute on function private.forum_thread(uuid,integer) to authenticated;
create function public.forum_thread(p_id uuid,p_page integer default 1) returns jsonb language sql security invoker set search_path='' as $$select private.forum_thread(p_id,p_page)$$;
revoke all on function public.forum_thread(uuid,integer) from public,anon;
grant execute on function public.forum_thread(uuid,integer) to authenticated;

revoke all on function private.forum_remove_own(uuid,boolean) from public,anon;
grant execute on function private.forum_remove_own(uuid,boolean) to authenticated;
create function public.forum_remove_own(p_id uuid,p_reply boolean default false) returns void language sql security invoker set search_path='' as $$select private.forum_remove_own(p_id,p_reply)$$;
revoke all on function public.forum_remove_own(uuid,boolean) from public,anon;
grant execute on function public.forum_remove_own(uuid,boolean) to authenticated;

revoke all on function private.forum_moderate(text,uuid,text,integer) from public,anon;
grant execute on function private.forum_moderate(text,uuid,text,integer) to authenticated;
create function public.forum_moderate(p_action text,p_target uuid,p_reason text,p_minutes integer default 60) returns void language sql security invoker set search_path='' as $$select private.forum_moderate(p_action,p_target,p_reason,p_minutes)$$;
revoke all on function public.forum_moderate(text,uuid,text,integer) from public,anon;
grant execute on function public.forum_moderate(text,uuid,text,integer) to authenticated;

revoke all on function private.forum_admin_queue() from public,anon;
grant execute on function private.forum_admin_queue() to authenticated;
create function public.forum_admin_queue() returns jsonb language sql security invoker set search_path='' as $$select private.forum_admin_queue()$$;
revoke all on function public.forum_admin_queue() from public,anon;
grant execute on function public.forum_admin_queue() to authenticated;

revoke all on function private.forum_can_post(),private.forum_author_name() from public,anon,authenticated;
commit;
