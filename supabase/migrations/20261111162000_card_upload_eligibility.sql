begin;
create or replace function public.student_card_status() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object(
 'status',v.status,'expires_at',v.expires_at,'submitted',v.submitted_at is not null,
 'can_upload',(v.status in ('pending','rejected') and v.expires_at>now() and v.submitted_at is null),
 'reason',case when v.status='rejected' then v.review_reason else null end)
 from private.student_card_verifications v where v.user_id=auth.uid()
 and exists(select 1 from private.student_identities i
 where i.user_id=auth.uid() and i.student_id=v.student_id)),
 jsonb_build_object('status','approved','can_upload',false));
$$;
commit;