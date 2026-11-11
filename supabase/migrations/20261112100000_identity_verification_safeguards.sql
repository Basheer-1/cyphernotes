-- Identity review safeguards: only card-verified student accounts may post
-- or become contributors. Rejected cards become resubmittable, not suspended.
begin;

create function private.is_student_card_verified() returns boolean
language sql stable security definer set search_path='' as $fn$
 select private.is_student() and exists(
  select 1 from private.approved_students d
  where d.auth_user_id=auth.uid()
    and d.account_status='active' and d.verification_status='verified'
 );
$fn$;
revoke all on function private.is_student_card_verified() from public,anon;
grant execute on function private.is_student_card_verified() to authenticated;

create or replace function private.forum_can_post() returns boolean
language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null
 and (
  private.is_student_card_verified()
  or (private.is_staff() and not exists(
   select 1 from private.approved_students d
   where d.auth_user_id=auth.uid() and d.verification_status<>'verified'
  ))
 )
 and not exists(
  select 1 from private.forum_restrictions f
  where f.user_id=auth.uid() and f.active and (f.until_at is null or f.until_at>now())
 );
$fn$;

-- Existing provisional threads/replies remain hidden until a genuine
-- administrator approves the current claim. Old bylines are rewritten
-- only for the same approved Auth user. Expiry removes unapproved content.
create function private.on_student_verification_approved()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if new.verification_status='verified' and old.verification_status is distinct from 'verified'
  and new.auth_user_id is not null then
  update private.forum_threads set author_name=new.student_name
   where author_id=new.auth_user_id and author_name='Provisional Student' and deleted_at is null;
  update private.forum_replies set author_name=new.student_name
   where author_id=new.auth_user_id and author_name='Provisional Student' and deleted_at is null;
 end if;
 return new;
end $fn$;
create trigger approved_student_forum_byline
after update of verification_status on private.approved_students
for each row execute function private.on_student_verification_approved();

create or replace function private.apply_contributor(
 p_phone text,p_reason text default ''
) returns void language plpgsql security definer set search_path='' as $fn$
declare d private.approved_students; a uuid;
begin
 if auth.uid() is null or not private.is_student_card_verified() or private.is_staff()
 then raise insufficient_privilege;end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,71));
 if p_phone is null or p_phone !~ '^[+]923[0-9]{9}$'
  or p_reason is null or length(p_reason)>1000 or p_reason ~ '[[:cntrl:]]'
 then raise exception 'Check phone and reason';end if;
 if exists(select 1 from private.contributor_applications
  where user_id=auth.uid() and status in ('pending','under_review'))
 then raise exception 'Application already submitted';end if;
 select s.* into d from private.approved_students s where auth_user_id=auth.uid() for share;
 insert into private.contributor_applications(
 user_id,student_id,student_name,verified_email,department,phone,reason)
 values(auth.uid(),d.student_id,d.student_name,d.verified_email,d.department,p_phone,btrim(p_reason))
 returning id into a;
 insert into private.contributor_events(application_id,user_id,actor_id,action)
 values(a,auth.uid(),auth.uid(),'pending');
end $fn$;

-- Preserve old rejected card evidence separately from the new submission.
create table private.student_card_review_history(
 id uuid primary key default gen_random_uuid(),
 student_id text not null references private.approved_students(student_id),
 user_id uuid not null references auth.users(id),
 object_path text not null unique,
 mime_type text not null,
 submitted_at timestamptz not null,
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 decision text,
 reason text,
 archived_at timestamptz not null default now()
);
alter table private.student_card_review_history enable row level security;
revoke all on private.student_card_review_history from public,anon,authenticated;
grant all on private.student_card_review_history to service_role;

create or replace function private.can_remove_unsubmitted_card(p_path text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select auth.uid() is not null and private.is_student()
 and p_path like auth.uid()::text||'/%'
 and not exists(select 1 from private.student_card_submissions c where c.object_path=p_path)
 and not exists(select 1 from private.student_card_review_history h where h.object_path=p_path);
$fn$;

create or replace function private.admin_review_student_card(
 p_student_id text,p_expected_generation integer,p_decision text,p_reason text
) returns void language plpgsql security definer set search_path='' as $fn$
declare d private.approved_students%rowtype;
declare c private.student_card_submissions%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_decision not in ('approved','rejected')
  or length(btrim(coalesce(p_reason,''))) not between 5 and 500
 then raise exception 'Invalid review';end if;
 select * into d from private.approved_students where student_id=p_student_id for update;
 select * into c from private.student_card_submissions where student_id=p_student_id for update;
 if not found or d.claim_generation<>p_expected_generation
  or d.verification_status<>'submitted' or d.provisional_until<=now()
  or c.user_id is distinct from d.auth_user_id or c.decision is not null
 then raise exception 'Application no longer reviewable';end if;
 if p_decision='approved' then
  update private.student_card_submissions set decision='approved',
   reviewed_at=now(),reviewed_by=auth.uid(),reason=btrim(p_reason)
  where student_id=p_student_id;
  update private.approved_students set verification_status='verified',
   student_card_verified_at=now(),provisional_until=null
  where student_id=p_student_id;
 else
  insert into private.student_card_review_history(
   student_id,user_id,object_path,mime_type,submitted_at,reviewed_at,
   reviewed_by,decision,reason)
  values(c.student_id,c.user_id,c.object_path,c.mime_type,c.submitted_at,
   now(),auth.uid(),'rejected',btrim(p_reason));
  delete from private.student_card_submissions where student_id=p_student_id;
  update private.approved_students
   set verification_status='pending',
    provisional_until=now()+interval '72 hours',
    student_card_verified_at=null
   where student_id=p_student_id;
 end if;
 insert into private.student_admin_events(student_id,actor_id,action,reason)
 values(p_student_id,auth.uid(),'card_'||p_decision,btrim(p_reason));
end $fn$;

create or replace function private.admin_retained_student_cards(p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $fn$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page';end if;
 return coalesce((select jsonb_agg(x) from (
  select h.student_id,d.student_name,d.department,d.verification_status,
   h.decision,h.submitted_at,h.reviewed_at,h.reason,
   exists(select 1 from storage.objects o where o.bucket_id='student-cards'
    and o.name=h.object_path) as image_available,
   h.object_path as evidence_path
  from (
   select student_id,object_path,decision,submitted_at,reviewed_at,reason
   from private.student_card_submissions where decision in ('approved','rejected')
   union all
   select student_id,object_path,decision,submitted_at,reviewed_at,reason
   from private.student_card_review_history where decision in ('approved','rejected')
  ) h join private.approved_students d on d.student_id=h.student_id
  order by h.reviewed_at desc nulls last,h.student_id,h.object_path
  limit 21 offset (p_page-1)*20
 ) x),'[]'::jsonb);
end $fn$;

-- Explicitly authorize historical retained evidence only to administrators.
create function private.admin_card_evidence_path(p_path text)
returns text language plpgsql stable security definer set search_path='' as $fn$
begin
 if not private.is_admin() or length(coalesce(p_path,''))>180 then raise insufficient_privilege;end if;
 return (select o.name from storage.objects o
  where o.bucket_id='student-cards' and o.name=p_path and (
   exists(select 1 from private.student_card_submissions c where c.object_path=p_path)
   or exists(select 1 from private.student_card_review_history h where h.object_path=p_path)
  ));
end $fn$;
revoke all on function private.admin_card_evidence_path(text) from public,anon;
grant execute on function private.admin_card_evidence_path(text) to authenticated;
create function public.admin_card_evidence_path(p_path text)
returns text language sql security invoker set search_path='' as $fn$
 select private.admin_card_evidence_path(p_path)
$fn$;
revoke all on function public.admin_card_evidence_path(text) from public,anon;
grant execute on function public.admin_card_evidence_path(text) to authenticated;

commit;