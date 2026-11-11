-- Provisional email ownership is NOT student identity verification.
-- New accounts receive 72 hours of provisional access; existing claimed non-admin
-- accounts are explicitly reclassified provisional without destroying existing data.
begin;
alter table private.approved_students
 add column verification_status text not null default 'unclaimed'
   check (verification_status in ('unclaimed','pending','submitted','verified','expired','rejected')),
 add column provisional_until timestamptz,
 add column student_card_verified_at timestamptz,
 add constraint provisional_student_consistency check (
   (verification_status not in ('pending','submitted') or provisional_until is not null)
   and (verification_status <> 'verified' or student_card_verified_at is not null)
 );

-- Preserve the existing administrator's linked identity; all other email claims
-- must now supply identity evidence (including previous "verified email" users).
update private.approved_students d set
 verification_status=case when exists (
   select 1 from public.staff_members s where s.user_id=d.auth_user_id and s.role='admin'
 ) then 'verified' else 'pending' end,
 provisional_until=case when exists (
   select 1 from public.staff_members s where s.user_id=d.auth_user_id and s.role='admin'
 ) then null else now()+interval '72 hours' end,
 student_card_verified_at=case when exists (
   select 1 from public.staff_members s where s.user_id=d.auth_user_id and s.role='admin'
 ) then now() else null end
where d.account_status='active' and d.auth_user_id is not null and d.verified_email is not null;

create function private.initialize_student_verification() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.verified_email is not null and new.account_status='active'
   and (TG_OP='INSERT' or old.verified_email is null) then
   new.verification_status:='pending';
   new.provisional_until:=now()+interval '72 hours';
   new.student_card_verified_at:=null;
 end if;
 return new;
end $$;
create trigger approved_student_new_claim_verification
 before insert or update on private.approved_students
 for each row execute function private.initialize_student_verification();

create or replace function private.is_student() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.approved_students d
 join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=d.verified_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 where u.id=(select auth.uid()) and (u.banned_until is null or u.banned_until<=now())
 and d.active and d.account_status='active' and d.email_verified_at is not null
 and (d.verification_status='verified' or
      (d.verification_status in ('pending','submitted') and d.provisional_until>now()))
 and g.revoked_at is null and g.expires_at>now()
 and (a.not_after is null or a.not_after>now())
 and g.session_id::text=(select auth.jwt()->>'session_id'));
$$;

create table private.student_card_submissions(
 student_id text primary key references private.approved_students(student_id),
 user_id uuid not null references auth.users(id),
 object_path text not null unique,
 mime_type text not null check(mime_type in ('image/jpeg','image/png','image/webp')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 decision text check(decision in ('approved','rejected')),
 reason text check(length(reason)<=500)
);
alter table private.student_card_submissions enable row level security;
revoke all on private.student_card_submissions from public,anon,authenticated;
grant all on private.student_card_submissions to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('student-cards','student-cards',false,2500000,
 array['image/jpeg','image/png','image/webp'])
 on conflict(id) do update set public=false,file_size_limit=2500000,
 allowed_mime_types=excluded.allowed_mime_types;

create function private.can_upload_student_card(p_path text)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and private.is_student()
 and p_path ~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
 and exists(select 1 from private.approved_students d
   where d.auth_user_id=auth.uid() and d.verification_status='pending'
    and d.provisional_until>now()
    and not exists(select 1 from private.student_card_submissions c
      where c.student_id=d.student_id))
 and (select count(*) from storage.objects o
   where o.bucket_id='student-cards' and o.name like auth.uid()::text||'/%')<3;
$$;
revoke all on function private.can_upload_student_card(text) from public,anon;
grant execute on function private.can_upload_student_card(text) to authenticated;
create policy student_cards_owner_upload on storage.objects for insert to authenticated
 with check(bucket_id='student-cards' and private.can_upload_student_card(name));
create policy student_cards_review_read on storage.objects for select to authenticated
 using(bucket_id='student-cards' and
   (private.is_admin() or
    (private.is_student() and name like auth.uid()::text||'/%')));
create policy student_cards_owner_cleanup on storage.objects for delete to authenticated
 using(bucket_id='student-cards' and
   (private.is_admin() or
    (private.is_student() and name like auth.uid()::text||'/%')));

create function private.submit_student_card(p_path text,p_mime text) returns void
language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype;
begin
 if not private.is_student() or p_mime not in ('image/jpeg','image/png','image/webp')
   or p_path !~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|png|webp)$')
 then raise insufficient_privilege;end if;
 select * into d from private.approved_students where auth_user_id=auth.uid() for update;
 if not found or d.verification_status<>'pending' or d.provisional_until<=now()
    or exists(select 1 from private.student_card_submissions where student_id=d.student_id)
 then raise insufficient_privilege;end if;
 if not exists(select 1 from storage.objects where bucket_id='student-cards' and name=p_path)
 then raise exception 'Uploaded card not found';end if;
 insert into private.student_card_submissions(student_id,user_id,object_path,mime_type)
 values(d.student_id,auth.uid(),p_path,p_mime);
 update private.approved_students set verification_status='submitted'
 where student_id=d.student_id;
end $$;
revoke all on function private.submit_student_card(text,text) from public,anon;
grant execute on function private.submit_student_card(text,text) to authenticated;
create function public.submit_student_card(p_path text,p_mime text) returns void
language sql security invoker set search_path='' as $$
 select private.submit_student_card(p_path,p_mime)
$$;
revoke all on function public.submit_student_card(text,text) from public,anon;
grant execute on function public.submit_student_card(text,text) to authenticated;

create function private.student_verification_status() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('status',verification_status,'expires_at',provisional_until,
 'has_card',exists(select 1 from private.student_card_submissions c
  where c.student_id=d.student_id))
 from private.approved_students d where d.auth_user_id=auth.uid() and private.is_student()
$$;
revoke all on function private.student_verification_status() from public,anon;
grant execute on function private.student_verification_status() to authenticated;
create function public.student_verification_status() returns jsonb
language sql security invoker set search_path='' as $$
 select private.student_verification_status()
$$;
revoke all on function public.student_verification_status() from public,anon;
grant execute on function public.student_verification_status() to authenticated;

create function private.admin_verification_queue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return coalesce((select jsonb_agg(x) from (
  select d.student_id,d.student_name,d.department,d.verified_email,d.account_status,
   d.verification_status,d.provisional_until,d.claim_generation,
   c.object_path,c.mime_type,c.submitted_at
  from private.approved_students d
  left join private.student_card_submissions c on c.student_id=d.student_id
  where d.verification_status in ('pending','submitted','expired','rejected')
  order by case when d.verification_status='submitted' then 0 else 1 end,
   c.submitted_at asc nulls last,d.updated_at desc limit 100
 ) x),'[]'::jsonb);
end $$;
revoke all on function private.admin_verification_queue() from public,anon;
grant execute on function private.admin_verification_queue() to authenticated;
create function public.admin_verification_queue() returns jsonb
language sql security invoker set search_path='' as $$
 select private.admin_verification_queue()
$$;
revoke all on function public.admin_verification_queue() from public,anon;
grant execute on function public.admin_verification_queue() to authenticated;

create function private.admin_student_card_path(p_student_id text) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return (select object_path from private.student_card_submissions where student_id=p_student_id);
end $$;
revoke all on function private.admin_student_card_path(text) from public,anon;
grant execute on function private.admin_student_card_path(text) to authenticated;
create function public.admin_student_card_path(p_student_id text) returns text
language sql security invoker set search_path='' as $$
 select private.admin_student_card_path(p_student_id)
$$;
revoke all on function public.admin_student_card_path(text) from public,anon;
grant execute on function public.admin_student_card_path(text) to authenticated;

create function private.admin_review_student_card(
 p_student_id text,p_expected_generation integer,p_decision text,p_reason text
) returns void language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_decision not in ('approved','rejected')
 or length(btrim(coalesce(p_reason,''))) not between 5 and 500 then
   raise exception 'Invalid review';end if;
 select * into d from private.approved_students where student_id=p_student_id for update;
 if not found or d.claim_generation<>p_expected_generation
 or d.verification_status<>'submitted'
 or d.provisional_until<=now()
 or not exists(select 1 from private.student_card_submissions c
   where c.student_id=p_student_id and c.user_id=d.auth_user_id and c.decision is null)
 then raise exception 'Application no longer reviewable';end if;
 update private.student_card_submissions set decision=p_decision,
 reviewed_at=now(),reviewed_by=auth.uid(),reason=btrim(p_reason)
 where student_id=p_student_id;
 if p_decision='approved' then
   update private.approved_students set verification_status='verified',
    student_card_verified_at=now(),provisional_until=null
   where student_id=p_student_id;
 else
   update private.approved_students set verification_status='rejected',
    account_status='suspended',active=false
   where student_id=p_student_id;
   update private.student_sessions set revoked_at=now() where user_id=d.auth_user_id;
   update private.student_challenges set consumed=true where student_id=p_student_id;
 end if;
 insert into private.student_admin_events(student_id,actor_id,action,reason)
 values(p_student_id,auth.uid(),'card_'||p_decision,p_reason);
end $$;
revoke all on function private.admin_review_student_card(text,integer,text,text) from public,anon;
grant execute on function private.admin_review_student_card(text,integer,text,text) to authenticated;
create function public.admin_review_student_card(
 p_student_id text,p_expected_generation integer,p_decision text,p_reason text
) returns void language sql security invoker set search_path='' as $$
 select private.admin_review_student_card(p_student_id,p_expected_generation,p_decision,p_reason)
$$;
revoke all on function public.admin_review_student_card(text,integer,text,text) from public,anon;
grant execute on function public.admin_review_student_card(text,integer,text,text) to authenticated;

-- Hard deadline is enforced in private.is_student() on every protected request,
-- even between scheduled cleanups. Expiry preserves a minimal admin review marker.
create function private.expire_provisional_claims_72h() returns integer
language plpgsql security definer set search_path='' as $$
declare d private.approved_students%rowtype; total integer:=0;
begin
 for d in select * from private.approved_students
   where verification_status in ('pending','submitted')
   and provisional_until<=now() and account_status='active'
   order by student_id for update skip locked loop
   update private.student_sessions set revoked_at=now() where user_id=d.auth_user_id;
   update private.student_challenges set consumed=true where student_id=d.student_id;
   delete from private.student_identities where student_id=d.student_id;
   delete from public.note_library where user_id=d.auth_user_id;
   update private.member_profiles set avatar_path=null where user_id=d.auth_user_id;
   update private.forum_threads set deleted_at=coalesce(deleted_at,now()) where author_id=d.auth_user_id;
   update private.forum_replies set deleted_at=coalesce(deleted_at,now()) where author_id=d.auth_user_id;
   update private.contributor_applications set status='rejected',
     decision_reason='Provisional account expired',updated_at=now()
     where user_id=d.auth_user_id and status in ('pending','under_review');
   delete from public.staff_members where user_id=d.auth_user_id and source='student';
   update private.approved_students set verified_email=null,email_verified_at=null,
    auth_user_id=null,registered_email=null,authorization_ref=null,
    account_status='suspended',active=false,
    verification_status='expired',claim_generation=claim_generation+1,
    updated_at=now()
    where student_id=d.student_id;
   total:=total+1;
 end loop;
 return total;
end $$;
revoke all on function private.expire_provisional_claims_72h() from public,anon,authenticated;
grant execute on function private.expire_provisional_claims_72h() to service_role;

-- Automation uses the hosted DB scheduler; no client-side deadline enforcement.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('cyphernotes-expire-provisional-students','*/10 * * * *',
 $$select private.expire_provisional_claims_72h()$$);
commit;
