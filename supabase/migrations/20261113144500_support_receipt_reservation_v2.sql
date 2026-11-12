-- Receipt reservation v2: server-owned upload path; avoid depending on
-- PostgREST JSON return shape, and exclude stale failed attempts from limits.
begin;

create or replace function private.submit_support_claim(
 p_method_id uuid,p_amount numeric,p_reference text,p_name text,p_phone text,
 p_note text default '',p_public_name boolean default false,
 p_public_amount boolean default false
) returns uuid language plpgsql security definer set search_path='' as $fn$
declare v_id uuid; v_name text; v_student text; v_department text;
declare v_user uuid; v_phone text; v_reference text; v_amount numeric;
begin
 v_reference:=btrim(coalesce(p_reference,''));
 v_amount:=p_amount;
 v_phone:=btrim(coalesce(p_phone,''));
 if p_method_id is null or not exists (
  select 1 from private.support_payment_methods where id=p_method_id and enabled)
  or v_amount is null or v_amount<1 or v_amount>1000000
  or round(v_amount,2)<>v_amount
  or length(v_reference) not between 5 and 120
  or v_reference !~ '^[A-Za-z0-9][A-Za-z0-9 /._-]{4,119}$'
  or v_phone !~ '^[+]923[0-9]{9}$'
  or length(coalesce(p_note,''))>350
  or coalesce(p_note,'') ~ '[[:cntrl:]]'
  or (p_public_amount is true and p_public_name is not true)
 then raise exception 'Invalid support claim';end if;

 if auth.uid() is not null then
  if not private.is_student_card_verified() then
   raise exception 'Verified student account required' using errcode='42501';
  end if;
  select d.student_name,d.student_id,d.department
    into v_name,v_student,v_department
  from private.approved_students d
  where d.auth_user_id=auth.uid()
    and d.verification_status='verified'
    and d.account_status='active';
  if v_student is null then
   raise exception 'Student identity unavailable' using errcode='42501';
  end if;
  v_user:=auth.uid();
 else
  v_name:=btrim(coalesce(p_name,''));
  if length(v_name) not between 2 and 100 or v_name ~ '[[:cntrl:]]'
   then raise exception 'Valid guest name required';end if;
 end if;
 if v_name is null or length(v_name)<2 then raise exception 'Identity unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('support:'||coalesce(v_user::text,v_phone),91));
 -- A missing receipt is never a confirmed submission. Exclude reservations
 -- that have expired, but keep completed and historical claim limits intact.
 if (select count(*) from private.support_claims
  where submitted_at>now()-interval '24 hours'
  and (proof_path is null or proof_ready or submitted_at>now()-interval '10 minutes')
  and ((v_user is not null and user_id=v_user)
   or (v_user is null and contact_phone=v_phone)))>=3
  or (select count(*) from private.support_claims
   where submitted_at>now()-interval '1 hour'
   and (proof_path is null or proof_ready or submitted_at>now()-interval '10 minutes'))>=60
 then raise exception 'Support claim limit reached';end if;
 insert into private.support_claims(method_id,user_id,student_id,donor_name,
  department,contact_phone,amount_pkr,transfer_reference,donor_note,
  public_name,public_amount)
 values(p_method_id,v_user,v_student,v_name,v_department,v_phone,v_amount,
  v_reference,btrim(coalesce(p_note,'')),coalesce(p_public_name,false),
  coalesce(p_public_amount,false))
 returning id into v_id;
 return v_id;
end $fn$;

-- No response payload needed: the server action generates an unpredictable
-- receipt path and both database and object storage accept exactly that path.
create function private.reserve_support_proof_claim_v2(
 p_method_id uuid,p_amount numeric,p_name text,p_phone text,p_note text,
 p_public_name boolean,p_public_amount boolean,p_path text
) returns void language plpgsql security definer set search_path='' as $fn$
declare v_id uuid; v_phone text;
begin
 if p_phone is null or p_phone !~ '^03[0-9]{9}$'
   or p_path is null or
   p_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
 then raise exception 'Invalid contact or receipt path';end if;
 v_phone:='+92'||substring(p_phone from 2);
 v_id:=private.submit_support_claim(p_method_id,p_amount,gen_random_uuid()::text,
   p_name,v_phone,p_note,p_public_name,p_public_amount);
 update private.support_claims set proof_path=p_path where id=v_id;
end $fn$;
revoke all on function private.reserve_support_proof_claim_v2(uuid,numeric,text,text,text,boolean,boolean,text) from public,anon,authenticated;
grant execute on function private.reserve_support_proof_claim_v2(uuid,numeric,text,text,text,boolean,boolean,text) to anon,authenticated;
create function public.reserve_support_proof_claim_v2(
 p_method_id uuid,p_amount numeric,p_name text,p_phone text,p_note text,
 p_public_name boolean,p_public_amount boolean,p_path text
) returns void language sql security invoker set search_path='' as $fn$
 select private.reserve_support_proof_claim_v2(
 p_method_id,p_amount,p_name,p_phone,p_note,p_public_name,p_public_amount,p_path);
$fn$;
revoke all on function public.reserve_support_proof_claim_v2(uuid,numeric,text,text,text,boolean,boolean,text) from public;
grant execute on function public.reserve_support_proof_claim_v2(uuid,numeric,text,text,text,boolean,boolean,text) to anon,authenticated;

create function private.finalize_support_proof_v2(p_path text) returns void
language plpgsql security definer set search_path='' as $fn$
declare c private.support_claims%rowtype;
begin
 if p_path is null or
   p_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
 then raise insufficient_privilege;end if;
 select * into c from private.support_claims where proof_path=p_path for update;
 if not found or c.proof_ready or c.submitted_at<=now()-interval '10 minutes'
   or not ((c.user_id is null and auth.uid() is null) or c.user_id=auth.uid())
 then raise insufficient_privilege;end if;
 if not exists(select 1 from storage.objects o
  where o.bucket_id='support-receipts' and o.name=p_path)
 then raise exception 'Receipt not uploaded';end if;
 update private.support_claims set proof_ready=true where id=c.id;
end $fn$;
revoke all on function private.finalize_support_proof_v2(text) from public,anon,authenticated;
grant execute on function private.finalize_support_proof_v2(text) to anon,authenticated;
create function public.finalize_support_proof_v2(p_path text) returns void
language sql security invoker set search_path='' as $fn$
 select private.finalize_support_proof_v2(p_path);
$fn$;
revoke all on function public.finalize_support_proof_v2(text) from public;
grant execute on function public.finalize_support_proof_v2(text) to anon,authenticated;

create function private.cancel_support_proof_v2(p_path text) returns void
language plpgsql security definer set search_path='' as $fn$
begin
 delete from private.support_claims c where c.proof_path=p_path
 and c.proof_ready=false and c.submitted_at>now()-interval '10 minutes'
 and ((c.user_id is null and auth.uid() is null) or c.user_id=auth.uid())
 and not exists(select 1 from storage.objects o
  where o.bucket_id='support-receipts' and o.name=p_path);
end $fn$;
revoke all on function private.cancel_support_proof_v2(text) from public,anon,authenticated;
grant execute on function private.cancel_support_proof_v2(text) to anon,authenticated;
create function public.cancel_support_proof_v2(p_path text) returns void
language sql security invoker set search_path='' as $fn$
 select private.cancel_support_proof_v2(p_path);
$fn$;
revoke all on function public.cancel_support_proof_v2(text) from public;
grant execute on function public.cancel_support_proof_v2(text) to anon,authenticated;

-- Disable the response-shape dependent original API for all public clients.
revoke execute on function public.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text) from anon,authenticated;
revoke execute on function public.finalize_support_proof(uuid) from anon,authenticated;
revoke execute on function public.cancel_support_proof(uuid) from anon,authenticated;
revoke execute on function private.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text) from anon,authenticated;
revoke execute on function private.finalize_support_proof(uuid) from anon,authenticated;
revoke execute on function private.cancel_support_proof(uuid) from anon,authenticated;
commit;