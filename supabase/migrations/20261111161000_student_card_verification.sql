begin;
create table private.student_card_verifications (
 student_id text primary key references private.approved_students(student_id),
 user_id uuid not null references auth.users(id),
 status text not null default 'pending' check(status in ('pending','approved','rejected','expired')),
 started_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '72 hours',
 object_path text,
 submitted_at timestamptz,
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 review_reason text not null default ''
);
create index student_card_queue on private.student_card_verifications(status,submitted_at desc);
alter table private.student_card_verifications enable row level security;
revoke all on private.student_card_verifications from public,anon,authenticated;
grant all on private.student_card_verifications to service_role;

-- The first OTP proof starts the 72-hour clock. Existing accounts are grandfathered
-- because they have no row in this new table; do not invalidate existing users.
create function private.start_provisional_claim() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if old.verified_email is null and new.verified_email is not null
    and new.auth_user_id is not null then
   insert into private.student_card_verifications(student_id,user_id,status,started_at,expires_at)
   values(new.student_id,new.auth_user_id,'pending',now(),now()+interval '72 hours')
   on conflict(student_id) do update set user_id=excluded.user_id,status='pending',
     started_at=now(),expires_at=now()+interval '72 hours',object_path=null,
     submitted_at=null,reviewed_at=null,reviewed_by=null,review_reason='';
 end if;
 return new;
end $$;
create trigger student_provisional_on_claim after update of verified_email on private.approved_students
for each row execute function private.start_provisional_claim();

-- If the binding is cleared (manual reset OR automatic expiry), remove personal
-- library data while retaining moderation and security audit records.
create function private.clear_student_personal_library() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.auth_user_id is not null and new.auth_user_id is null then
  delete from public.note_library where user_id=old.auth_user_id;
 end if;
 return new;
end $$;
create trigger student_clear_library after update of auth_user_id on private.approved_students
for each row execute function private.clear_student_personal_library();

create or replace function private.is_student() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.approved_students d
 join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=d.verified_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 left join private.student_card_verifications v on v.student_id=d.student_id and v.user_id=u.id
 where u.id=(select auth.uid()) and (u.banned_until is null or u.banned_until<=now())
 and d.active and d.account_status='active' and d.email_verified_at is not null
 and (v.student_id is null or v.status='approved'
      or (v.status in ('pending','rejected') and v.expires_at>now()))
 and g.revoked_at is null and g.expires_at>now() and (a.not_after is null or a.not_after>now())
 and g.session_id::text=(select auth.jwt()->>'session_id'));
$$;
-- A returning member can inspect their own provisional deadline.
create function public.student_card_status() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object(
 'status',v.status,'expires_at',v.expires_at,'submitted',v.submitted_at is not null,
 'reason',case when v.status='rejected' then v.review_reason else null end)
 from private.student_card_verifications v where v.user_id=auth.uid()
 and exists(select 1 from private.student_identities i
 where i.user_id=auth.uid() and i.student_id=v.student_id)),
 jsonb_build_object('status','approved'));
$$;
revoke all on function public.student_card_status() from public,anon;
grant execute on function public.student_card_status() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('student-cards','student-cards',false,3145728,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create function private.can_upload_student_card() returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_student() and exists(select 1 from private.student_card_verifications v
 where v.user_id=auth.uid() and v.status in ('pending','rejected')
 and v.expires_at>now() and v.submitted_at is null)
 and (select count(*) from storage.objects o where o.bucket_id='student-cards'
 and split_part(o.name,'/',1)=auth.uid()::text)<5;
$$;
revoke all on function private.can_upload_student_card() from public,anon;
grant execute on function private.can_upload_student_card() to authenticated;
create policy cards_owner_upload on storage.objects for insert to authenticated
with check(bucket_id='student-cards'
 and split_part(name,'/',1)=auth.uid()::text and private.can_upload_student_card());
create policy cards_owner_read on storage.objects for select to authenticated
using(bucket_id='student-cards' and (
(split_part(name,'/',1)=auth.uid()::text and private.is_student()) or private.is_admin()));
create policy cards_admin_remove on storage.objects for delete to authenticated
using(bucket_id='student-cards' and private.is_admin());

-- Only the session owner can submit an existing uploaded object.
create function public.submit_student_card(p_path text) returns void
language plpgsql security definer set search_path='' as $$
declare v private.student_card_verifications;
begin
 if auth.uid() is null or not private.is_student() or p_path is null
    or length(p_path)>180 or split_part(p_path,'/',1)<>auth.uid()::text
 then raise insufficient_privilege;end if;
 select * into v from private.student_card_verifications where user_id=auth.uid() for update;
 if not found or v.status not in ('pending','rejected') or v.expires_at<=now()
 or v.submitted_at is not null then raise insufficient_privilege;end if;
 if not exists(select 1 from storage.objects o where o.bucket_id='student-cards'
 and o.name=p_path and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp'))
 then raise exception 'Upload not found';end if;
 update private.student_card_verifications
 set status='pending',object_path=p_path,submitted_at=now(),review_reason=''
 where student_id=v.student_id;
end $$;
revoke all on function public.submit_student_card(text) from public,anon;
grant execute on function public.submit_student_card(text) to authenticated;

create function public.admin_card_queue() returns jsonb
language sql stable security definer set search_path='' as $$
 select case when private.is_admin() then coalesce((
 select jsonb_agg(x) from (
 select v.student_id,d.student_name,d.department,v.user_id,
 v.status,v.started_at,v.expires_at,v.submitted_at,v.object_path is not null as has_card
 from private.student_card_verifications v
 join private.approved_students d using(student_id)
 where (v.status in ('pending','rejected','expired') or v.submitted_at is not null)
 order by v.submitted_at desc nulls last,v.started_at desc limit 100
 )x),'[]'::jsonb) else null end;
$$;
revoke all on function public.admin_card_queue() from public,anon;
grant execute on function public.admin_card_queue() to authenticated;
create function public.admin_card_path(p_user uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return (select object_path from private.student_card_verifications where user_id=p_user);
end $$;
revoke all on function public.admin_card_path(uuid) from public,anon;
grant execute on function public.admin_card_path(uuid) to authenticated;
create function public.admin_review_student_card(p_student_id text,p_decision text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v private.student_card_verifications;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_decision not in ('approved','rejected') or p_reason is null
 or length(btrim(p_reason)) not between 5 and 500 then raise exception 'Invalid decision';end if;
 select * into v from private.student_card_verifications where student_id=p_student_id for update;
 if not found or v.status not in ('pending','rejected') or v.expires_at<=now()
 or v.submitted_at is null or v.object_path is null then raise exception 'No reviewable card';end if;
 if v.user_id=auth.uid() then raise insufficient_privilege;end if;
 update private.student_card_verifications set status=p_decision,
 reviewed_by=auth.uid(),reviewed_at=now(),review_reason=btrim(p_reason),
 submitted_at=case when p_decision='rejected' then null else submitted_at end
 where student_id=p_student_id;
 insert into private.student_admin_events(student_id,actor_id,action,reason)
 values(p_student_id,auth.uid(),'card_'||p_decision,btrim(p_reason));
end $$;
revoke all on function public.admin_review_student_card(text,text,text) from public,anon;
grant execute on function public.admin_review_student_card(text,text,text) to authenticated;

-- Cleanup is also a safety net: authorization denies provisional accounts after
-- 72 hours even if the scheduler fails.
create function private.expire_provisional_students() returns integer
language plpgsql security definer set search_path='' as $$
declare v private.student_card_verifications; n integer:=0;
begin
 for v in select * from private.student_card_verifications
 where status in ('pending','rejected') and expires_at<=now()
 for update skip locked loop
  update private.student_card_verifications set status='expired' where student_id=v.student_id;
  update private.student_sessions set revoked_at=now() where user_id=v.user_id;
  update private.student_challenges set consumed=true where student_id=v.student_id;
  update private.forum_threads set deleted_at=coalesce(deleted_at,now())
    where author_id=v.user_id;
  update private.forum_replies set deleted_at=coalesce(deleted_at,now())
    where author_id=v.user_id;
  update private.contributor_applications set status='rejected',
    decision_reason='Identity verification expired',updated_at=now()
    where user_id=v.user_id and status in ('pending','under_review');
  update private.member_profiles set avatar_path=null where user_id=v.user_id;
  delete from private.student_identities where student_id=v.student_id;
  update private.approved_students set verified_email=null,email_verified_at=null,
    registered_email=null,auth_user_id=null,recovery_email=null,
    active=false,account_status='suspended',
    claim_generation=claim_generation+1,updated_at=now()
    where student_id=v.student_id and auth_user_id=v.user_id;
  n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function private.expire_provisional_students() from public,anon,authenticated;
grant execute on function private.expire_provisional_students() to service_role;
commit;