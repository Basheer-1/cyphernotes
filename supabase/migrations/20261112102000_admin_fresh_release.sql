-- Explicit admin-only release of a disputed/expired Student ID for
-- fresh registration. Not part of ordinary card rejection/resubmission.
begin;
create or replace function public.admin_manage_student(
 p_student_id text,p_operation text,p_reason text,
 p_expected_generation integer,p_recovery_email text default null
) returns void language plpgsql security definer set search_path='' as $fn$
declare d private.approved_students%rowtype;
declare c private.student_card_submissions%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500
  or p_reason ~ '[[:cntrl:]]' then raise exception 'A review reason is required';end if;
 select * into d from private.approved_students where student_id=p_student_id for update;
 if not found or d.claim_generation is distinct from p_expected_generation
 then raise exception 'Record changed; reload before retrying';end if;
 if p_operation is null or p_operation not in
  ('suspend','reactivate','reset','recover','release')
 then raise exception 'Invalid operation';end if;
 if p_operation='reactivate' and d.verified_email is null and d.recovery_email is null
 then raise exception 'Set an approved recovery target before reactivation';end if;
 if p_operation='recover' and
  (p_recovery_email is null or length(p_recovery_email)>254
   or p_recovery_email<>lower(btrim(p_recovery_email))
   or p_recovery_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
 then raise exception 'Valid recovery email required';end if;
 if p_operation='recover' and (
  exists(select 1 from private.approved_students
   where verified_email=p_recovery_email and student_id<>d.student_id)
  or exists(select 1 from auth.users u join public.staff_members m on m.user_id=u.id
   where lower(u.email)=p_recovery_email))
 then raise exception 'Recovery target unavailable';end if;
 update private.student_sessions set revoked_at=now() where user_id=d.auth_user_id;
 update private.student_challenges set consumed=true where student_id=d.student_id;
 if p_operation='release' then
  if exists(select 1 from public.staff_members m where m.user_id=d.auth_user_id and m.role='admin')
  then raise exception 'Cannot release an administrator-linked Student ID';end if;
  -- Preserve an audit trail and reviewed identity document without attaching
  -- the previous claimant's personal actions to a future claim.
  select * into c from private.student_card_submissions where student_id=d.student_id for update;
  if found then
   insert into private.student_card_review_history(
    student_id,user_id,object_path,mime_type,submitted_at,reviewed_at,
    reviewed_by,decision,reason
   ) values(c.student_id,c.user_id,c.object_path,c.mime_type,
    c.submitted_at,now(),auth.uid(),coalesce(c.decision,'expired'),
    'Student ID association released by administrator');
   delete from private.student_card_submissions where student_id=d.student_id;
  end if;
  delete from public.note_library where user_id=d.auth_user_id;
  delete from private.member_notifications where user_id=d.auth_user_id;
  update private.member_profiles set avatar_path=null where user_id=d.auth_user_id;
  update private.forum_threads set deleted_at=coalesce(deleted_at,now())
   where author_id=d.auth_user_id;
  update private.forum_replies set deleted_at=coalesce(deleted_at,now())
   where author_id=d.auth_user_id;
  update private.contributor_applications set status='rejected',
   decision_reason='Identity association released',updated_at=now()
   where user_id=d.auth_user_id and status in ('pending','under_review');
  delete from public.staff_members where user_id=d.auth_user_id and source='student';
 end if;
 if p_operation in ('reset','recover','release') then
  delete from private.student_identities where student_id=d.student_id;
  update private.approved_students set
   verified_email=null,email_verified_at=null,auth_user_id=null,
   registered_email=null,authorization_ref=null,
   recovery_email=case when p_operation='recover' then p_recovery_email end,
   verification_status='unclaimed',provisional_until=null,
   student_card_verified_at=null,
   active=p_operation in ('recover','release'),
   account_status=case when p_operation in ('recover','release')
    then 'unclaimed' else 'suspended' end
   where student_id=d.student_id;
 elsif p_operation='suspend' then
  update private.approved_students set active=false,account_status='suspended'
   where student_id=d.student_id;
 else
  update private.approved_students set active=true,
   account_status=case when verified_email is not null then 'active' else 'unclaimed' end
  where student_id=d.student_id;
 end if;
 update private.approved_students
  set claim_generation=claim_generation+1,updated_at=now()
 where student_id=d.student_id;
 insert into private.student_admin_events(student_id,actor_id,action,reason)
 values(d.student_id,auth.uid(),p_operation,p_reason);
end $fn$;
commit;