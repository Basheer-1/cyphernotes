-- Feature branch only. Apply after backup verification; no identity reassignment.
begin;
alter table public.staff_members add column source text not null default 'legacy' check(source in ('legacy','student'));
alter table public.staff_members add constraint student_members_contributor_only check(source<>'student' or role='contributor');
create or replace function private.is_staff() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.staff_members where user_id=auth.uid() and (source='legacy' or private.is_student()));
$$;
drop policy staff_read_self on public.staff_members;
create policy staff_read_self on public.staff_members for select to authenticated using(user_id=(select auth.uid()) and (source='legacy' or (select private.is_student())));

create table private.member_profiles(
 user_id uuid primary key references auth.users(id),
 id uuid not null unique default gen_random_uuid(),
 avatar_path text unique,
 updated_at timestamptz not null default now(),
 check(avatar_path is null or avatar_path ~ ('^'||user_id::text||'/[0-9a-f-]{36}\.webp$'))
);
create table private.contributor_applications(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id),
 student_id text not null,student_name text not null,verified_email text not null,department text,
 phone text not null check(phone ~ '^\+[1-9][0-9]{7,14}$'),
 reason text not null default '' check(length(reason)<=1000),
 status text not null default 'pending' check(status in ('pending','under_review','approved','rejected')),
 decision_reason text not null default '' check(length(decision_reason)<=500),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create unique index contributor_one_active on private.contributor_applications(user_id) where status in ('pending','under_review');
create index contributor_review_queue on private.contributor_applications(status,created_at,id);
create index contributor_history on private.contributor_applications(user_id,created_at desc);
create table private.contributor_events(
 id uuid primary key default gen_random_uuid(),application_id uuid references private.contributor_applications(id),
 user_id uuid not null references auth.users(id),actor_id uuid not null references auth.users(id),
 action text not null check(action in ('pending','under_review','approved','rejected','revoked')),
 reason text not null default '',created_at timestamptz not null default now()
);
create index contributor_events_user on private.contributor_events(user_id,created_at desc);
alter table private.member_profiles enable row level security;
alter table private.contributor_applications enable row level security;
alter table private.contributor_events enable row level security;
revoke all on private.member_profiles,private.contributor_applications,private.contributor_events from public,anon,authenticated;
grant all on private.member_profiles,private.contributor_applications,private.contributor_events to service_role;
insert into private.member_profiles(user_id) select user_id from public.staff_members on conflict do nothing;
create function private.new_member_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into private.member_profiles(user_id) values(new.user_id) on conflict do nothing;return new;end $$;
revoke all on function private.new_member_profile() from public,anon,authenticated;
create trigger staff_profile after insert on public.staff_members for each row execute function private.new_member_profile();

create function private.account_profile() returns jsonb language plpgsql security definer set search_path='' as $$
declare d private.approved_students; m public.staff_members; p private.member_profiles;
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff()) then raise insufficient_privilege;end if;
 select * into m from public.staff_members where user_id=auth.uid();
 if private.is_student() then select s.* into d from private.approved_students s where auth_user_id=auth.uid();end if;
 insert into private.member_profiles(user_id) values(auth.uid()) on conflict do nothing;
 select * into p from private.member_profiles where user_id=auth.uid();
 return jsonb_build_object('student_name',coalesce(d.student_name,case when m.role='admin' then 'Administrator' else 'Contributor' end),
 'student_id',d.student_id,'verified_email',coalesce(d.verified_email,(select email from auth.users where id=auth.uid())),
 'account_status',coalesce(d.account_status,'active'),'department',d.department,'role',coalesce(m.role,'student'),
 'profile_id',p.id,'avatar_version',case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end);
end $$;
create function private.apply_contributor(p_phone text,p_reason text default '') returns void language plpgsql security definer set search_path='' as $$
declare d private.approved_students; a uuid;
begin
 if auth.uid() is null or not private.is_student() or private.is_staff() then raise insufficient_privilege;end if;
 -- One lock per identity: serializes duplicate applications and decisions.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,71));
 if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' or p_reason is null or length(p_reason)>1000 or p_reason ~ '[[:cntrl:]]' then raise exception 'Check phone and reason';end if;
 if exists(select 1 from private.contributor_applications where user_id=auth.uid() and (status in ('pending','under_review') or updated_at>now()-interval '7 days'))
 or exists(select 1 from private.contributor_events where user_id=auth.uid() and action='revoked' and created_at>now()-interval '7 days') then raise exception 'An application is active or the seven-day waiting period has not ended';end if;
 select s.* into d from private.approved_students s where auth_user_id=auth.uid() for share;
 insert into private.contributor_applications(user_id,student_id,student_name,verified_email,department,phone,reason)
 values(auth.uid(),d.student_id,d.student_name,d.verified_email,d.department,p_phone,btrim(p_reason)) returning id into a;
 insert into private.contributor_events(application_id,user_id,actor_id,action) values(a,auth.uid(),auth.uid(),'pending');
end $$;
create function private.my_applications() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not (private.is_student() or private.is_staff()) then raise insufficient_privilege;end if;
 return jsonb_build_object('applications',coalesce((select jsonb_agg(x) from(select id,status,reason,decision_reason,created_at,updated_at from private.contributor_applications where user_id=auth.uid() order by created_at desc,id limit 20)x),'[]'),
 'events',coalesce((select jsonb_agg(x) from(select action,reason,created_at from private.contributor_events where user_id=auth.uid() order by created_at desc,id limit 50)x),'[]'));
end $$;
create function private.review_contributor(p_id uuid,p_status text,p_expected_status text,p_reason text default '') returns void language plpgsql security definer set search_path='' as $$
declare a private.contributor_applications; target uuid;
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 select user_id into target from private.contributor_applications where id=p_id;
 if target is null then raise exception 'Application unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text,71));
 select * into a from private.contributor_applications where id=p_id for update;
 if a.status is distinct from p_expected_status or a.status not in ('pending','under_review') then raise exception 'Application changed; reload';end if;
 if p_status is null or p_status not in ('under_review','approved','rejected') or p_status=a.status then raise exception 'Invalid decision';end if;
 if p_reason is null or length(p_reason)>500 or p_reason ~ '[[:cntrl:]]' or (p_status='rejected' and length(btrim(p_reason))<5) then raise exception 'Add a decision reason (5–500 characters for rejection)';end if;
 if p_status='approved' then
  -- Never merge identities or approve a reset/rebound/suspended student.
  perform 1 from private.approved_students d join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
  join auth.users u on u.id=i.user_id and lower(u.email)=d.verified_email
  where d.student_id=a.student_id and d.auth_user_id=a.user_id and d.verified_email=a.verified_email
  and d.active and d.account_status='active' and d.email_verified_at is not null and (u.banned_until is null or u.banned_until<=now()) for share of d,i,u;
  if not found then raise exception 'Student identity changed; reject and request a new application';end if;
  if exists(select 1 from public.staff_members where user_id=a.user_id) then raise exception 'Account already has staff access';end if;
  insert into public.staff_members(user_id,role,source) values(a.user_id,'contributor','student');
 end if;
 update private.contributor_applications set status=p_status,decision_reason=btrim(p_reason),updated_at=now() where id=a.id;
 insert into private.contributor_events(application_id,user_id,actor_id,action,reason) values(a.id,a.user_id,auth.uid(),p_status,btrim(p_reason));
end $$;
create function private.revoke_contributor(p_user uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 or p_reason ~ '[[:cntrl:]]' then raise exception 'A reason is required (5–500 characters)';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,71));
 delete from public.staff_members where user_id=p_user and role='contributor';
 if not found then raise exception 'Contributor unavailable; administrator roles cannot be revoked here';end if;
 insert into private.contributor_events(user_id,actor_id,action,reason) values(p_user,auth.uid(),'revoked',btrim(p_reason));
end $$;
create function private.contributor_admin_list(p_page integer default 1,p_status text default 'active') returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 if p_page is null or p_page not between 1 and 10000 or p_status is null or p_status not in ('active','pending','under_review','approved','rejected','all','members') then raise exception 'Invalid filter';end if;
 return jsonb_build_object('applications',coalesce((select jsonb_agg(x) from(select a.* from private.contributor_applications a where p_status='all' or (p_status='active' and status in ('pending','under_review')) or status=p_status order by created_at desc,id limit 21 offset (p_page-1)*20)x),'[]'),
 'members',case when p_status='members' then coalesce((select jsonb_agg(x) from(select m.user_id,m.source,coalesce(d.student_name,'Contributor') as name from public.staff_members m left join private.approved_students d on d.auth_user_id=m.user_id where m.role='contributor' order by m.created_at,m.user_id limit 21 offset (p_page-1)*20)x),'[]') else '[]'::jsonb end);
end $$;
create function private.contributor_admin_history(p_user uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.is_admin() then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(x) from(select action,reason,created_at from private.contributor_events where user_id=p_user order by created_at desc,id limit 100)x),'[]');
end $$;

-- Private aggregation: no client-writable statistics or duplicate joins to pages.
create index notes_published_contributor_subject on public.notes(contributor_id,subject_id) where status='published' and active_render_id is not null;
create view private.contributor_counts as
 select n.contributor_id,s.department_id,count(*)::integer as notes from public.notes n
 join public.subjects s on s.id=n.subject_id join public.note_renders r on r.id=n.active_render_id and r.note_id=n.id and r.state='ready'
 where n.status='published' group by n.contributor_id,s.department_id;
create view private.contributor_public as
 select p.id,p.user_id,
 coalesce(d.student_name,(select nullif(btrim(n.contributor_name),'') from public.notes n where n.contributor_id=m.user_id and n.status='published' and n.contributor_name<>'' order by n.created_at,n.id limit 1),'Contributor') as name,
 case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end as avatar_version,
 coalesce((select sum(c.notes)::integer from private.contributor_counts c where c.contributor_id=m.user_id),0) as notes,
 coalesce((select array_agg(de.name order by de.name,de.id) from public.departments de where exists(select 1 from private.contributor_counts c where c.contributor_id=m.user_id and c.department_id=de.id) or lower(de.name)=lower(d.department)),'{}'::text[]) as departments
 from public.staff_members m join private.member_profiles p on p.user_id=m.user_id
 left join private.approved_students d on d.auth_user_id=m.user_id
 where m.source='legacy' or (d.active and d.account_status='active' and d.email_verified_at is not null and exists(select 1 from private.student_identities i where i.user_id=m.user_id and i.student_id=d.student_id));
revoke all on private.contributor_counts,private.contributor_public from public,anon,authenticated;
create function private.contributor_directory(p_query text default '',p_department uuid default null,p_sort text default 'notes',p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 if p_query is null or length(p_query)>100 or p_sort is null or p_sort not in ('notes','name') or p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid filters';end if;
 return coalesce((select jsonb_agg(x) from(select p.id,p.name,p.avatar_version,p.notes,p.departments from private.contributor_public p
 where strpos(lower(p.name),lower(btrim(p_query)))>0 and (p_department is null or exists(select 1 from private.contributor_counts c where c.contributor_id=p.user_id and c.department_id=p_department) or exists(select 1 from private.approved_students d join public.departments de on lower(de.name)=lower(d.department) where d.auth_user_id=p.user_id and de.id=p_department))
 order by case when p_sort='notes' then p.notes end desc,lower(p.name) collate "C",p.id limit 25 offset (p_page-1)*24)x),'[]');
end $$;
create function private.contributor_leaderboards(p_page integer default 1) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page';end if;
 return coalesce((select jsonb_agg(x) from(select de.id,de.name,coalesce((select jsonb_agg(ranked order by ranked.rank) from(
 select p.id,p.name,p.avatar_version,c.notes,row_number() over(order by c.notes desc,lower(p.name) collate "C",p.id) as rank
 from private.contributor_counts c join private.contributor_public p on p.user_id=c.contributor_id where c.department_id=de.id
 order by c.notes desc,lower(p.name) collate "C",p.id limit 10)ranked),'[]') as leaders
 from public.departments de order by de.name,de.id limit 7 offset (p_page-1)*6)x),'[]');
end $$;

-- Private Storage: browser writes are deliberately denied. A broker-authenticated
-- image Edge Function accepts only normalized server-encoded WebP.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatars','avatars',false,150000,array['image/webp']);
create function private.avatar_location(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.can_read_education() then raise insufficient_privilege;end if;
 return (select p.avatar_path from private.member_profiles p where p.id=p_id and (p.user_id=auth.uid() or exists(select 1 from private.contributor_public c where c.id=p.id)));
end $$;
-- The policy needs a narrow helper, not SELECT on the underlying private tables.
create function private.can_read_avatar(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.can_read_education() and exists(select 1 from private.member_profiles p where p.avatar_path=p_path and (p.user_id=auth.uid() or exists(select 1 from private.contributor_public c where c.id=p.id)));
$$;
revoke all on function private.can_read_avatar(text) from public,anon;
grant execute on function private.can_read_avatar(text) to authenticated;
create policy avatar_read on storage.objects for select to authenticated using(bucket_id='avatars' and private.can_read_avatar(name));
-- Broker uses optimistic locking so simultaneous replacements cannot delete the winner.
create function public.commit_avatar(p_user uuid,p_expected text,p_path text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_user is null or (p_path is not null and p_path !~ ('^'||p_user::text||'/[0-9a-f-]{36}\.webp$')) then raise exception 'Invalid path';end if;
 update private.member_profiles set avatar_path=p_path,updated_at=now() where user_id=p_user and avatar_path is not distinct from p_expected;
 return found;
end $$;
revoke all on function public.commit_avatar(uuid,text,text) from public,anon,authenticated;
grant execute on function public.commit_avatar(uuid,text,text) to service_role;

revoke all on function private.account_profile() from public,anon;
grant execute on function private.account_profile() to authenticated;
create function public.account_profile() returns jsonb language sql security invoker set search_path='' as $$select private.account_profile()$$;
revoke all on function public.account_profile() from public,anon;
grant execute on function public.account_profile() to authenticated;

revoke all on function private.apply_contributor(text,text) from public,anon;
grant execute on function private.apply_contributor(text,text) to authenticated;
create function public.apply_contributor(p_phone text,p_reason text default '') returns void language sql security invoker set search_path='' as $$select private.apply_contributor(p_phone,p_reason)$$;
revoke all on function public.apply_contributor(text,text) from public,anon;
grant execute on function public.apply_contributor(text,text) to authenticated;

revoke all on function private.my_applications() from public,anon;
grant execute on function private.my_applications() to authenticated;
create function public.my_applications() returns jsonb language sql security invoker set search_path='' as $$select private.my_applications()$$;
revoke all on function public.my_applications() from public,anon;
grant execute on function public.my_applications() to authenticated;

revoke all on function private.review_contributor(uuid,text,text,text) from public,anon;
grant execute on function private.review_contributor(uuid,text,text,text) to authenticated;
create function public.review_contributor(p_id uuid,p_status text,p_expected_status text,p_reason text default '') returns void language sql security invoker set search_path='' as $$select private.review_contributor(p_id,p_status,p_expected_status,p_reason)$$;
revoke all on function public.review_contributor(uuid,text,text,text) from public,anon;
grant execute on function public.review_contributor(uuid,text,text,text) to authenticated;

revoke all on function private.revoke_contributor(uuid,text) from public,anon;
grant execute on function private.revoke_contributor(uuid,text) to authenticated;
create function public.revoke_contributor(p_user uuid,p_reason text) returns void language sql security invoker set search_path='' as $$select private.revoke_contributor(p_user,p_reason)$$;
revoke all on function public.revoke_contributor(uuid,text) from public,anon;
grant execute on function public.revoke_contributor(uuid,text) to authenticated;

revoke all on function private.contributor_admin_list(integer,text) from public,anon;
grant execute on function private.contributor_admin_list(integer,text) to authenticated;
create function public.contributor_admin_list(p_page integer default 1,p_status text default 'active') returns jsonb language sql security invoker set search_path='' as $$select private.contributor_admin_list(p_page,p_status)$$;
revoke all on function public.contributor_admin_list(integer,text) from public,anon;
grant execute on function public.contributor_admin_list(integer,text) to authenticated;

revoke all on function private.contributor_admin_history(uuid) from public,anon;
grant execute on function private.contributor_admin_history(uuid) to authenticated;
create function public.contributor_admin_history(p_user uuid) returns jsonb language sql security invoker set search_path='' as $$select private.contributor_admin_history(p_user)$$;
revoke all on function public.contributor_admin_history(uuid) from public,anon;
grant execute on function public.contributor_admin_history(uuid) to authenticated;

revoke all on function private.contributor_directory(text,uuid,text,integer) from public,anon;
grant execute on function private.contributor_directory(text,uuid,text,integer) to authenticated;
create function public.contributor_directory(p_query text default '',p_department uuid default null,p_sort text default 'notes',p_page integer default 1) returns jsonb language sql security invoker set search_path='' as $$select private.contributor_directory(p_query,p_department,p_sort,p_page)$$;
revoke all on function public.contributor_directory(text,uuid,text,integer) from public,anon;
grant execute on function public.contributor_directory(text,uuid,text,integer) to authenticated;

revoke all on function private.contributor_leaderboards(integer) from public,anon;
grant execute on function private.contributor_leaderboards(integer) to authenticated;
create function public.contributor_leaderboards(p_page integer default 1) returns jsonb language sql security invoker set search_path='' as $$select private.contributor_leaderboards(p_page)$$;
revoke all on function public.contributor_leaderboards(integer) from public,anon;
grant execute on function public.contributor_leaderboards(integer) to authenticated;

revoke all on function private.avatar_location(uuid) from public,anon;
grant execute on function private.avatar_location(uuid) to authenticated;
create function public.avatar_location(p_id uuid) returns text language sql security invoker set search_path='' as $$select private.avatar_location(p_id)$$;
revoke all on function public.avatar_location(uuid) from public,anon;
grant execute on function public.avatar_location(uuid) to authenticated;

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
 or exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=target and not (m.source='student' and u.id=d.auth_user_id and d.verified_email=target and exists(select 1 from private.student_identities i where i.user_id=u.id and i.student_id=d.student_id)))) then target:=null;end if;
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
 and not exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id where lower(u.email)=c.registered_email and not (m.source='student' and u.id=d.auth_user_id and d.verified_email=c.registered_email and exists(select 1 from private.student_identities i where i.user_id=u.id and i.student_id=d.student_id)));
$$;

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
 if exists(select 1 from public.staff_members where user_id=p_user_id and not (source='student' and p_user_id=d.auth_user_id and d.verified_email=c.registered_email and exists(select 1 from private.student_identities i where i.user_id=p_user_id and i.student_id=d.student_id))) then return false;end if;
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


create function public.avatar_change_state(p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not private.student_budget('avatar:'||p_user::text,12) then return null;end if;
 return (select jsonb_build_object('path',avatar_path) from private.member_profiles where user_id=p_user);
end $$;
revoke all on function public.avatar_change_state(uuid) from public,anon,authenticated;
grant execute on function public.avatar_change_state(uuid) to service_role;

commit;
