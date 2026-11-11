begin;
-- Do not reset an account merely because the administration has not yet
-- reviewed a card submitted before the student's deadline.
create or replace function private.expire_provisional_students() returns integer
language plpgsql security definer set search_path='' as $$
declare v private.student_card_verifications; n integer:=0;
begin
 for v in select * from private.student_card_verifications
 where status in ('pending','rejected') and expires_at<=now()
 and submitted_at is null for update skip locked loop
  update private.student_card_verifications set status='expired' where student_id=v.student_id;
  update private.student_sessions set revoked_at=now() where user_id=v.user_id;
  update private.student_challenges set consumed=true where student_id=v.student_id;
  update private.forum_threads set deleted_at=coalesce(deleted_at,now()) where author_id=v.user_id;
  update private.forum_replies set deleted_at=coalesce(deleted_at,now()) where author_id=v.user_id;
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
-- A review can complete after the deadline if the card was submitted in time.
create or replace function public.admin_review_student_card(p_student_id text,p_decision text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v private.student_card_verifications;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_decision not in ('approved','rejected') or p_reason is null
 or length(btrim(p_reason)) not between 5 and 500 then raise exception 'Invalid decision';end if;
 select * into v from private.student_card_verifications where student_id=p_student_id for update;
 if not found or v.status not in ('pending','rejected')
 or v.submitted_at is null or v.object_path is null
 or v.submitted_at>v.expires_at then raise exception 'No reviewable card';end if;
 if v.user_id=auth.uid() then raise insufficient_privilege;end if;
 update private.student_card_verifications set status=p_decision,
 reviewed_by=auth.uid(),reviewed_at=now(),review_reason=btrim(p_reason),
 submitted_at=case when p_decision='rejected' then null else submitted_at end
 where student_id=p_student_id;
 insert into private.student_admin_events(student_id,actor_id,action,reason)
 values(p_student_id,auth.uid(),'card_'||p_decision,btrim(p_reason));
end $$;
-- Delete own abandoned upload, not other users' submitted cards.
create policy cards_owner_remove on storage.objects for delete to authenticated
using(bucket_id='student-cards' and split_part(name,'/',1)=auth.uid()::text
 and private.is_student() and exists(select 1 from private.student_card_verifications
 where user_id=auth.uid() and status in ('pending','rejected')));
commit;