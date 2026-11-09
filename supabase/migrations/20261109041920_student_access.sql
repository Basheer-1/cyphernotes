-- REVIEW ONLY: do not apply to production before identity/provider approval.
begin;
create table private.approved_students (
 student_id text primary key check(student_id ~ '^[A-Z0-9][A-Z0-9-]{0,31}$'),
 student_name text not null check(length(btrim(student_name)) between 1 and 160 and student_name !~ '[[:cntrl:]]'),
 registered_email text unique check(registered_email=lower(btrim(registered_email)) and length(registered_email)<=254 and registered_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 authorization_ref text check(length(authorization_ref) between 1 and 200),
 auth_user_id uuid unique references auth.users(id),
 active boolean not null default true,
 department text check(length(department)<=120 and department !~ '[[:cntrl:]]'),program text check(length(program)<=120 and program !~ '[[:cntrl:]]'),semester smallint check(semester between 1 and 8),
 updated_at timestamptz not null default now(),
 check(registered_email is null or authorization_ref is not null)
);
create table private.student_identities (
 user_id uuid primary key references auth.users(id),
 student_id text not null unique references private.approved_students(student_id),
 verified_at timestamptz not null default now()
);
create table private.student_sessions (
 session_id uuid primary key,user_id uuid not null references auth.users(id),
 expires_at timestamptz not null default now()+interval '7 days',revoked_at timestamptz
);
create index student_sessions_user_idx on private.student_sessions(user_id);
create table private.student_challenges (
 id uuid primary key default gen_random_uuid(),student_id text references private.approved_students(student_id),
 lookup_key text not null,registered_email text,created_at timestamptz not null default now(),
 attempts integer not null default 0,consumed boolean not null default false
);
create index student_challenges_key_idx on private.student_challenges(lookup_key,created_at);
create table private.student_limits (key text not null,window_start timestamptz not null,hits integer not null,primary key(key,window_start));
alter table private.approved_students enable row level security;
alter table private.student_identities enable row level security;
alter table private.student_sessions enable row level security;
alter table private.student_challenges enable row level security;
alter table private.student_limits enable row level security;
revoke all on private.approved_students,private.student_identities,private.student_sessions,private.student_challenges,private.student_limits from public,anon,authenticated;
grant all on private.approved_students,private.student_identities,private.student_sessions,private.student_challenges,private.student_limits to service_role;

-- No caller-supplied user ID. Current directory, live Auth session and explicit
-- broker-created reader grant are checked on every request, including direct REST.
create function private.is_student() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.approved_students d
 join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=d.registered_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 where u.id=(select auth.uid()) and (u.banned_until is null or u.banned_until<=now()) and d.active and d.authorization_ref is not null
 and g.revoked_at is null and g.expires_at>now() and (a.not_after is null or a.not_after>now())
 and g.session_id::text=(select auth.jwt()->>'session_id'));
$$;
create function private.can_read_education() returns boolean language sql stable security definer set search_path='' as $$
 select private.is_staff() or private.is_student();
$$;
revoke all on function private.is_student(),private.can_read_education() from public,anon;
grant execute on function private.is_student(),private.can_read_education() to authenticated;
create function public.student_reader_profile() returns text language sql stable security definer set search_path='' as $$
 select d.student_name from private.approved_students d join private.student_identities i using(student_id)
 where i.user_id=(select auth.uid()) and private.is_student();
$$;
revoke all on function public.student_reader_profile() from public,anon;
grant execute on function public.student_reader_profile() to authenticated;
create function public.revoke_student_sessions(p_all boolean default false) returns void language sql security definer set search_path='' as $$
 update private.student_sessions set revoked_at=now() where user_id=(select auth.uid())
 and (p_all or session_id::text=(select auth.jwt()->>'session_id'));
$$;
revoke all on function public.revoke_student_sessions(boolean) from public,anon;
grant execute on function public.revoke_student_sessions(boolean) to authenticated;

-- Narrow trusted-operator import. Missing IDs are never removed. Email changes
-- are deliberately refused: independently re-authorize/revoke before rebinding.
create function public.import_approved_students(p_rows jsonb,p_authorization_ref text default null) returns integer
language plpgsql security definer set search_path='' as $$
declare r jsonb; total integer:=0; old_email text;
begin
 if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>5000 then raise exception 'Invalid batch'; end if;
 for r in select value from jsonb_array_elements(p_rows) loop
  select registered_email into old_email from private.approved_students where student_id=r->>'student_id' for update;
  if old_email is not null and old_email is distinct from nullif(r->>'registered_email','') then raise exception 'Email reauthorization required'; end if;
  insert into private.approved_students(student_id,student_name,registered_email,authorization_ref,department,program,semester)
  values(r->>'student_id',r->>'student_name',nullif(r->>'registered_email',''),case when nullif(r->>'registered_email','') is not null then p_authorization_ref end,r->>'department',r->>'program',nullif(r->>'semester','')::smallint)
  on conflict(student_id) do update set student_name=excluded.student_name,registered_email=excluded.registered_email,
   authorization_ref=coalesce(excluded.authorization_ref,private.approved_students.authorization_ref),department=excluded.department,program=excluded.program,semester=excluded.semester,updated_at=now();
  total:=total+1;
 end loop;
 return total;
end $$;
create function public.student_provisioning_batch() returns table(student_id text,registered_email text,existing_user uuid)
language sql security definer set search_path='' as $$
 select d.student_id,d.registered_email,u.id from private.approved_students d left join auth.users u on lower(u.email)=d.registered_email
 where d.active and d.registered_email is not null and d.authorization_ref is not null and d.auth_user_id is null limit 500;
$$;
create function public.bind_student_auth(p_student_id text,p_user_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.staff_members where user_id=p_user_id) then raise exception 'Staff account cannot be enrolled'; end if;
 update private.approved_students d set auth_user_id=p_user_id where student_id=p_student_id and d.active and d.authorization_ref is not null
 and (d.auth_user_id is null or d.auth_user_id=p_user_id) and exists(select 1 from auth.users where id=p_user_id and lower(email)=d.registered_email);
 if not found then raise exception 'Binding refused'; end if;
end $$;

create function private.student_budget(p_key text,p_cap integer) returns boolean language plpgsql set search_path='' as $$
declare used integer;
begin
 insert into private.student_limits(key,window_start,hits) values(p_key,date_trunc('hour',now()),1)
 on conflict(key,window_start) do update set hits=private.student_limits.hits+1 returning hits into used;
 return used<=p_cap;
end $$;
revoke all on function private.student_budget(text,integer) from public,anon,authenticated;
-- All decisions, including unknown IDs, receive an opaque challenge and generic UI.
create function public.begin_student_challenge(p_student_id text,p_lookup_key text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype; c uuid:=gen_random_uuid(); permitted boolean;
begin
 perform pg_advisory_xact_lock(93041920);
 delete from private.student_challenges where created_at<now()-interval '1 day';
 delete from private.student_limits where window_start<date_trunc('hour',now())-interval '1 day';
 permitted:=private.student_budget('send:global',60);
 if not permitted then return jsonb_build_object('challenge',c,'email',null); end if;
 permitted:=private.student_budget('send:'||p_lookup_key,4) and permitted;
 if exists(select 1 from private.student_challenges where lookup_key=p_lookup_key and created_at>now()-interval '60 seconds') then permitted:=false; end if;
 select * into d from private.approved_students where student_id=p_student_id and active and registered_email is not null and authorization_ref is not null and auth_user_id is not null;

 -- Bounded global storage even during invalid-ID floods. Synthetic UUID still returned.
 if permitted then
  update private.student_challenges set consumed=true where lookup_key=p_lookup_key;
  insert into private.student_challenges(id,student_id,lookup_key,registered_email) values(c,d.student_id,p_lookup_key,d.registered_email);
 end if;
 return jsonb_build_object('challenge',c,'email',case when permitted then d.registered_email end);
end $$;
create function public.attempt_student_challenge(p_challenge uuid) returns text
language plpgsql security definer set search_path='' as $$
declare c private.student_challenges%rowtype;
begin
 perform pg_advisory_xact_lock(93041920);
 if not private.student_budget('verify:global',600) then return null; end if;
 select * into c from private.student_challenges where id=p_challenge for update;
 if not found or c.consumed or c.created_at<now()-interval '5 minutes' or c.attempts>=6 then return null; end if;
 update private.student_challenges set attempts=attempts+1 where id=p_challenge;
 if not private.student_budget('verify:'||c.lookup_key,20) then return null; end if;
 return c.registered_email;
end $$;
create function public.complete_student_challenge(p_challenge uuid,p_user_id uuid,p_session_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare c private.student_challenges%rowtype;
begin
 select * into c from private.student_challenges where id=p_challenge for update;
 if not found or c.consumed or c.attempts<1 or c.attempts>6 or c.created_at<now()-interval '5 minutes' then return false; end if;
 if not exists(select 1 from private.approved_students d join auth.users u on u.id=d.auth_user_id
 join auth.sessions s on s.user_id=u.id and s.id=p_session_id
 where d.student_id=c.student_id and d.active and d.authorization_ref is not null
 and d.registered_email=c.registered_email and lower(u.email)=c.registered_email and u.id=p_user_id) then return false; end if;
 insert into private.student_identities(user_id,student_id) values(p_user_id,c.student_id) on conflict(user_id) do update set verified_at=now() where private.student_identities.student_id=excluded.student_id;
 if not found then return false; end if;
 insert into private.student_sessions(session_id,user_id) values(p_session_id,p_user_id);
 update private.student_challenges set consumed=true where id=p_challenge;
 return true;
end $$;
revoke all on function public.import_approved_students(jsonb,text),public.student_provisioning_batch(),public.bind_student_auth(text,uuid),public.begin_student_challenge(text,text),public.attempt_student_challenge(uuid),public.complete_student_challenge(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.import_approved_students(jsonb,text),public.student_provisioning_batch(),public.bind_student_auth(text,uuid),public.begin_student_challenge(text,text),public.attempt_student_challenge(uuid),public.complete_student_challenge(uuid,uuid,uuid) to service_role;

-- Replace every formerly public educational SELECT path. Existing staff writes,
-- ownership, original PDFs and render sealing remain unchanged.
drop policy notes_public on public.notes;
drop policy notes_authenticated_read on public.notes;
create policy notes_authenticated_read on public.notes for select to authenticated using(
 (status='published' and active_render_id is not null and (select private.can_read_education()))
 or (select private.is_admin()) or ((select private.is_staff()) and contributor_id=(select auth.uid())));
drop policy departments_read on public.departments;
drop policy subjects_read on public.subjects;
create policy departments_read on public.departments for select to authenticated using((select private.can_read_education()));
create policy subjects_read on public.subjects for select to authenticated using((select private.can_read_education()));
revoke select on public.notes,public.departments,public.subjects from anon;
revoke select(lecturer_names,contributor_name) on public.notes from anon;
revoke execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) from anon;
comment on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) is 'Authenticated reader-only search; invoker RLS enforces live student grant or staff membership.';
commit;
