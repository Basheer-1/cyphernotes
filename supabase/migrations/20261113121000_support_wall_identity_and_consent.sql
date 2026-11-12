-- Keep Top Supporters amounts grouped by the actual donor identity, not
-- by a potentially shared public display name.
begin;
create or replace function private.support_public_wall() returns jsonb
language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object(
  'verified_count',(select count(*) from private.support_claims where status='verified'),
  'recent',coalesce((select jsonb_agg(x) from (
    select donor_name as name,department,
      case when public_amount then amount_pkr end as amount,reviewed_at
    from private.support_claims
    where status='verified' and public_name
    order by reviewed_at desc nulls last,id desc limit 20
  ) x),'[]'::jsonb),
  'top',coalesce((select jsonb_agg(x) from (
    select (array_agg(donor_name order by reviewed_at desc,id desc))[1] as name,
      (array_agg(department order by reviewed_at desc,id desc))[1] as department,
      sum(amount_pkr) as total_amount,count(*) as contributions
    from private.support_claims
    where status='verified' and public_name and public_amount
    group by coalesce(user_id::text,lower(guest_email))
    order by sum(amount_pkr) desc
    limit 10
  ) x),'[]'::jsonb)
 );
$fn$;

create function private.admin_change_support_visibility(
 p_id uuid,p_public_name boolean,p_public_amount boolean,p_reason text
) returns void language plpgsql security definer set search_path='' as $fn$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if length(btrim(coalesce(p_reason,''))) not between 8 and 500
   or (p_public_amount and not p_public_name)
 then raise exception 'Invalid visibility or review reason';end if;
 update private.support_claims set
 public_name=coalesce(p_public_name,false),
 public_amount=coalesce(p_public_amount,false)
 where id=p_id and status='verified';
 if not found then raise exception 'Verified support claim not found';end if;
 insert into private.support_audit(actor_id,target_id,object_kind,action,reason)
 values(auth.uid(),p_id,'claim','visibility_changed',btrim(p_reason));
end $fn$;
revoke all on function private.admin_change_support_visibility(uuid,boolean,boolean,text) from public,anon;
grant execute on function private.admin_change_support_visibility(uuid,boolean,boolean,text) to authenticated;
create function public.admin_change_support_visibility(
 p_id uuid,p_public_name boolean,p_public_amount boolean,p_reason text
) returns void language sql security invoker set search_path='' as $fn$
 select private.admin_change_support_visibility(p_id,p_public_name,p_public_amount,p_reason);
$fn$;
revoke all on function public.admin_change_support_visibility(uuid,boolean,boolean,text) from public,anon;
grant execute on function public.admin_change_support_visibility(uuid,boolean,boolean,text) to authenticated;
commit;