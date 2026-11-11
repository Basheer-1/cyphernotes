begin;
CREATE OR REPLACE FUNCTION public.admin_manage_student(p_student_id text, p_operation text, p_reason text, p_expected_generation integer, p_recovery_email text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d private.approved_students%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_reason is null or length(btrim(p_reason)) not between 5 and 500 or p_reason ~ '[[:cntrl:]]' then raise exception 'A review reason is required';end if;
 select * into d from private.approved_students where student_id=p_student_id for update;
 if not found or d.claim_generation is distinct from p_expected_generation then raise exception 'Record changed; reload before retrying';end if;
 if p_operation is null or p_operation not in ('suspend','reactivate','reset','recover') then raise exception 'Invalid operation';end if;
 if p_operation='reactivate' and d.verified_email is null and d.recovery_email is null then raise exception 'Set an approved recovery target before reactivation';end if;
 if p_operation='recover' and (p_recovery_email is null or length(p_recovery_email)>254 or p_recovery_email<>lower(btrim(p_recovery_email)) or p_recovery_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Valid recovery email required';end if;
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
end $function$
;
commit;
