-- Voluntary support proof images, private review and 11-digit phone input.
-- Historical claims and transfer references remain unchanged.
begin;
alter table private.support_claims add column proof_path text unique,
 add column proof_ready boolean not null default false;
alter table private.support_claims add constraint support_proof_path_shape
 check(proof_path is null or proof_path ~ '^[0-9a-f-]{36}[.](jpg|png|webp)$');
-- Internally continue storing normalized E.164 numbers; UI collects 03XXXXXXXXX.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('support-receipts','support-receipts',false,2500000,
 array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=2500000,
allowed_mime_types=excluded.allowed_mime_types;

create function private.can_upload_support_receipt(p_path text) returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists (
  select 1 from private.support_claims c
  where c.proof_path=p_path and not c.proof_ready
   and c.submitted_at>now()-interval '10 minutes'
   and (c.user_id is null and auth.uid() is null or c.user_id=auth.uid())
 );
$fn$;
revoke all on function private.can_upload_support_receipt(text) from public,anon,authenticated;
grant execute on function private.can_upload_support_receipt(text) to anon,authenticated;

create policy support_receipt_reserved_insert on storage.objects
for insert to anon,authenticated
with check (bucket_id='support-receipts' and private.can_upload_support_receipt(name));
create policy support_receipt_admin_select on storage.objects
for select to authenticated
using (bucket_id='support-receipts' and private.is_admin());

-- The original reference-based function remains internal only. All new clients
-- must reserve a random claim ID and attach a receipt, never supply a transaction ID.
revoke execute on function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean)
 from anon,authenticated;
revoke execute on function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean)
 from anon,authenticated;

create function private.reserve_support_proof_claim(
 p_method_id uuid,p_amount numeric,p_name text,p_phone text,p_note text,
 p_public_name boolean,p_public_amount boolean,p_ext text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v_id uuid;v_phone text;v_path text;
begin
 if p_phone is null or p_phone !~ '^03[0-9]{9}$'
   or p_ext not in ('jpg','png','webp')
 then raise exception 'Invalid contact or proof format';end if;
 -- Existing DB validation and rate limiting run before reservation.
 v_phone:='+92'||substring(p_phone from 2);
 v_id:=private.submit_support_claim(p_method_id,p_amount,gen_random_uuid()::text,
   p_name,v_phone,p_note,p_public_name,p_public_amount);
 v_path:=v_id::text||'.'||p_ext;
 update private.support_claims set proof_path=v_path where id=v_id;
 return jsonb_build_object('id',v_id,'path',v_path);
end $fn$;
revoke all on function private.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text)
 from public,anon,authenticated;
grant execute on function private.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text)
 to anon,authenticated;
create function public.reserve_support_proof_claim(
 p_method_id uuid,p_amount numeric,p_name text,p_phone text,p_note text,
 p_public_name boolean,p_public_amount boolean,p_ext text
) returns jsonb language sql security invoker set search_path='' as $fn$
 select private.reserve_support_proof_claim(p_method_id,p_amount,p_name,p_phone,
 p_note,p_public_name,p_public_amount,p_ext);
$fn$;
revoke all on function public.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text) from public;
grant execute on function public.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text)
 to anon,authenticated;

create function private.finalize_support_proof(p_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
declare c private.support_claims%rowtype;
begin
 select * into c from private.support_claims where id=p_id for update;
 if not found or c.proof_ready or c.proof_path is null or
    c.submitted_at<=now()-interval '10 minutes' or
    not (c.user_id is null and auth.uid() is null or c.user_id=auth.uid())
 then raise insufficient_privilege;end if;
 if not exists(select 1 from storage.objects o
  where o.bucket_id='support-receipts' and o.name=c.proof_path)
 then raise exception 'Receipt upload not found';end if;
 update private.support_claims set proof_ready=true where id=p_id;
end $fn$;
revoke all on function private.finalize_support_proof(uuid) from public,anon,authenticated;
grant execute on function private.finalize_support_proof(uuid) to anon,authenticated;
create function public.finalize_support_proof(p_id uuid) returns void
language sql security invoker set search_path='' as $fn$
 select private.finalize_support_proof(p_id);
$fn$;
revoke all on function public.finalize_support_proof(uuid) from public;
grant execute on function public.finalize_support_proof(uuid) to anon,authenticated;

create function private.cancel_support_proof(p_id uuid)
returns void language plpgsql security definer set search_path='' as $fn$
begin
 delete from private.support_claims c where c.id=p_id and not c.proof_ready
 and c.submitted_at>now()-interval '10 minutes'
 and (c.user_id is null and auth.uid() is null or c.user_id=auth.uid())
 and not exists(select 1 from storage.objects o
   where o.bucket_id='support-receipts' and o.name=c.proof_path);
end $fn$;
revoke all on function private.cancel_support_proof(uuid) from public,anon,authenticated;
grant execute on function private.cancel_support_proof(uuid) to anon,authenticated;
create function public.cancel_support_proof(p_id uuid) returns void
language sql security invoker set search_path='' as $fn$
 select private.cancel_support_proof(p_id);
$fn$;
revoke all on function public.cancel_support_proof(uuid) from public;
grant execute on function public.cancel_support_proof(uuid) to anon,authenticated;

create function private.admin_support_proof_path(p_id uuid) returns text
language plpgsql stable security definer set search_path='' as $fn$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return (select proof_path from private.support_claims where id=p_id and proof_ready);
end $fn$;
revoke all on function private.admin_support_proof_path(uuid) from public,anon,authenticated;
grant execute on function private.admin_support_proof_path(uuid) to authenticated;
create function public.admin_support_proof_path(p_id uuid) returns text
language sql security invoker set search_path='' as $fn$
 select private.admin_support_proof_path(p_id);
$fn$;
revoke all on function public.admin_support_proof_path(uuid) from public,anon;
grant execute on function public.admin_support_proof_path(uuid) to authenticated;

-- Existing verified/pending historical records remain visible for auditing;
-- newly reserved receipt claims appear only after proof finalization.
create or replace function private.admin_support_dashboard() returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return jsonb_build_object(
 'methods',coalesce((select jsonb_agg(x) from (
  select id,label,recipient_name,payment_identifier,instructions,
   enabled,sort_order from private.support_payment_methods
  order by sort_order,label) x),'[]'::jsonb),
 'claims',coalesce((select jsonb_agg(x) from (
  select c.id,c.method_id,m.label as payment_method,c.user_id,c.student_id,
   c.donor_name,c.department,c.guest_email,c.contact_phone,c.amount_pkr,
   c.transfer_reference,c.donor_note,c.public_name,c.public_amount,
   c.status,c.submitted_at,c.reviewed_at,c.review_reason,
   (c.proof_path is not null and c.proof_ready) as has_proof
  from private.support_claims c
  join private.support_payment_methods m on m.id=c.method_id
  where c.proof_path is null or c.proof_ready
  order by case when c.status='pending' then 0 else 1 end,
   c.submitted_at desc limit 100) x),'[]'::jsonb));
end $fn$;
commit;