-- Fix escaped + in phone validator without weakening identity, cooldown or moderation rules.
begin;
alter table private.contributor_applications drop constraint contributor_applications_phone_check;
alter table private.contributor_applications add constraint contributor_applications_phone_check
 check (phone ~ '^[+]923[0-9]{9}$');
create or replace function private.apply_contributor(p_phone text,p_reason text default '') returns void language plpgsql security definer set search_path='' as $$
declare d private.approved_students; a uuid;
begin
 if auth.uid() is null or not private.is_student() or private.is_staff() then raise insufficient_privilege;end if;
 -- One lock per identity: serializes duplicate applications and decisions.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,71));
 if p_phone is null or p_phone !~ '^[+]923[0-9]{9}$' or p_reason is null or length(p_reason)>1000 or p_reason ~ '[[:cntrl:]]' then raise exception 'Check phone and reason';end if;
 if exists(select 1 from private.contributor_applications where user_id=auth.uid() and (status in ('pending','under_review') or updated_at>now()-interval '7 days'))
 or exists(select 1 from private.contributor_events where user_id=auth.uid() and action='revoked' and created_at>now()-interval '7 days') then raise exception 'An application is active or the seven-day waiting period has not ended';end if;
 select s.* into d from private.approved_students s where auth_user_id=auth.uid() for share;
 insert into private.contributor_applications(user_id,student_id,student_name,verified_email,department,phone,reason)
 values(auth.uid(),d.student_id,d.student_name,d.verified_email,d.department,p_phone,btrim(p_reason)) returning id into a;
 insert into private.contributor_events(application_id,user_id,actor_id,action) values(a,auth.uid(),auth.uid(),'pending');
end $$;
commit;
