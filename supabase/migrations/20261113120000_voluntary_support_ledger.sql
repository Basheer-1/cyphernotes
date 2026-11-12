-- CypherNotes voluntary site-support ledger (NOT a payment processor).
-- Claims remain PENDING until an admin independently confirms bank credit.
begin;
create table private.support_payment_methods (
 id uuid primary key default gen_random_uuid(),
 label text not null check(length(label) between 3 and 100),
 recipient_name text not null check(length(recipient_name) between 3 and 120),
 payment_identifier text not null check(length(payment_identifier) between 5 and 160),
 instructions text not null default '' check(length(instructions)<=700),
 enabled boolean not null default true,
 sort_order integer not null default 0 check(sort_order between -1000 and 1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table private.support_payment_methods enable row level security;
revoke all on private.support_payment_methods from public,anon,authenticated;
grant all on private.support_payment_methods to service_role;

insert into private.support_payment_methods
 (label,recipient_name,payment_identifier,instructions,sort_order)
values('Bank Alfalah (bank transfer)','Shahid Hussain Shahani',
 'PK06ALFH0011001001680443',
 'Use your bank app to transfer voluntarily. Confirm the recipient and IBAN in your bank before paying. Keep your transaction reference. A submitted claim is not proof of payment.',0);

create table private.support_claims (
 id uuid primary key default gen_random_uuid(),
 method_id uuid not null references private.support_payment_methods(id),
 user_id uuid references auth.users(id),
 student_id text,
 donor_name text not null check(length(donor_name) between 2 and 100),
 department text,
 guest_email text,
 amount_pkr numeric(12,2) not null check(amount_pkr between 1 and 1000000),
 transfer_reference text not null check(length(transfer_reference) between 5 and 120),
 donor_note text not null default '' check(length(donor_note)<=350),
 public_name boolean not null default false,
 public_amount boolean not null default false,
 status text not null default 'pending'
  check(status in ('pending','verified','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id),
 review_reason text check(review_reason is null or length(review_reason) between 5 and 500),
 constraint guest_support_email check(
  (user_id is null and guest_email is not null) or user_id is not null
 ),
 constraint public_amount_requires_name check(not public_amount or public_name)
);
create unique index support_claim_method_reference_unique
 on private.support_claims(method_id,lower(btrim(transfer_reference)));
create index support_claims_status_time on private.support_claims(status,submitted_at desc);
create index support_claims_user_time on private.support_claims(user_id,submitted_at desc);
alter table private.support_claims enable row level security;
revoke all on private.support_claims from public,anon,authenticated;
grant all on private.support_claims to service_role;

create table private.support_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id),
 target_id uuid not null,
 object_kind text not null check(object_kind in ('method','claim')),
 action text not null,
 reason text not null,
 created_at timestamptz not null default now()
);
alter table private.support_audit enable row level security;
revoke all on private.support_audit from public,anon,authenticated;
grant all on private.support_audit to service_role;

-- Public output is payment destination configuration intentionally visible
-- to anyone; never expose claims, private emails or transfer references.
create function private.support_enabled_methods() returns jsonb
language sql stable security definer set search_path='' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',id,'label',label,'recipient_name',recipient_name,
  'payment_identifier',payment_identifier,'instructions',instructions)
  order by sort_order,label),'[]'::jsonb)
 from private.support_payment_methods where enabled;
$fn$;
revoke all on function private.support_enabled_methods() from public,anon;
grant execute on function private.support_enabled_methods() to anon,authenticated;
create function public.support_enabled_methods() returns jsonb
language sql stable security invoker set search_path='' as $fn$
 select private.support_enabled_methods();
$fn$;
revoke all on function public.support_enabled_methods() from public;
grant execute on function public.support_enabled_methods() to anon,authenticated;

create function private.support_public_wall() returns jsonb
language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object(
  'verified_count',(select count(*) from private.support_claims where status='verified'),
  'recent',coalesce((select jsonb_agg(x) from (
    select donor_name as name,department,
     case when public_amount then amount_pkr end as amount,
     reviewed_at
    from private.support_claims
    where status='verified' and public_name
    order by reviewed_at desc nulls last,id desc limit 20
  ) x),'[]'::jsonb),
  'top',coalesce((select jsonb_agg(x) from (
    select donor_name as name,department,
      sum(amount_pkr) as total_amount,count(*) as contributions
    from private.support_claims
    where status='verified' and public_name and public_amount
    group by donor_name,department
    order by sum(amount_pkr) desc,donor_name limit 10
  ) x),'[]'::jsonb)
 );
$fn$;
revoke all on function private.support_public_wall() from public,anon;
grant execute on function private.support_public_wall() to anon,authenticated;
create function public.support_public_wall() returns jsonb
language sql stable security invoker set search_path='' as $fn$
 select private.support_public_wall();
$fn$;
revoke all on function public.support_public_wall() from public;
grant execute on function public.support_public_wall() to anon,authenticated;

-- All submissions are claims, not receipts. Anonymous spam is bounded by
-- per-email and site-wide limits, and duplicate references cannot be reused.
create function private.submit_support_claim(
 p_method_id uuid,p_amount numeric,p_reference text,p_name text,p_email text,
 p_note text default '',p_public_name boolean default false,
 p_public_amount boolean default false
) returns uuid language plpgsql security definer set search_path='' as $fn$
declare v_id uuid; v_name text; v_student text; v_department text;
declare v_user uuid; v_email text; v_reference text; v_amount numeric;
begin
 v_reference:=btrim(coalesce(p_reference,''));
 v_amount:=p_amount;
 if p_method_id is null or not exists (
  select 1 from private.support_payment_methods where id=p_method_id and enabled)
  or v_amount is null or v_amount<1 or v_amount>1000000
  or round(v_amount,2)<>v_amount
  or length(v_reference) not between 5 and 120
  or v_reference !~ '^[A-Za-z0-9][A-Za-z0-9 /._-]{4,119}$'
  or length(coalesce(p_note,''))>350
  or coalesce(p_note,'') ~ '[[:cntrl:]]'
  or p_public_amount is true and p_public_name is not true
 then raise exception 'Invalid support claim';end if;
 -- Bind the verified student name/department on the server, never from form.
 if private.is_student_card_verified() then
  select d.student_name,d.student_id,d.department,d.verified_email
   into v_name,v_student,v_department,v_email
  from private.approved_students d where d.auth_user_id=auth.uid()
   and d.verification_status='verified' and d.account_status='active';
  v_user:=auth.uid();
 else
  v_name:=btrim(coalesce(p_name,''));
  v_email:=lower(btrim(coalesce(p_email,'')));
  if length(v_name) not between 2 and 100
   or v_name ~ '[[:cntrl:]]'
   or length(v_email)>254
   or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  then raise exception 'Valid guest name and contact email required';end if;
 end if;
 if v_name is null or length(v_name)<2 then raise exception 'Identity unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended('support:'||coalesce(v_user::text,v_email),91));
 if (select count(*) from private.support_claims
  where submitted_at>now()-interval '24 hours'
  and ((v_user is not null and user_id=v_user)
   or (v_user is null and guest_email=v_email)))>=3
  or (select count(*) from private.support_claims
   where submitted_at>now()-interval '1 hour')>=60
 then raise exception 'Support claim limit reached';end if;
 insert into private.support_claims(method_id,user_id,student_id,donor_name,
  department,guest_email,amount_pkr,transfer_reference,donor_note,
  public_name,public_amount)
 values(p_method_id,v_user,v_student,v_name,v_department,
  case when v_user is null then v_email end,v_amount,v_reference,
  btrim(coalesce(p_note,'')),coalesce(p_public_name,false),
  coalesce(p_public_amount,false))
 returning id into v_id;
 return v_id;
end $fn$;
revoke all on function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) to anon,authenticated;
create function public.submit_support_claim(
 p_method_id uuid,p_amount numeric,p_reference text,p_name text,p_email text,
 p_note text default '',p_public_name boolean default false,p_public_amount boolean default false
) returns uuid language sql security invoker set search_path='' as $fn$
 select private.submit_support_claim(p_method_id,p_amount,p_reference,p_name,
  p_email,p_note,p_public_name,p_public_amount);
$fn$;
revoke all on function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) from public;
grant execute on function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) to anon,authenticated;

create function private.admin_support_dashboard() returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 return jsonb_build_object(
  'methods',coalesce((select jsonb_agg(x) from (
    select id,label,recipient_name,payment_identifier,instructions,
      enabled,sort_order from private.support_payment_methods
    order by sort_order,label
  ) x),'[]'::jsonb),
  'claims',coalesce((select jsonb_agg(x) from (
    select c.id,c.method_id,m.label as payment_method,c.user_id,c.student_id,
      c.donor_name,c.department,c.guest_email,c.amount_pkr,c.transfer_reference,
      c.donor_note,c.public_name,c.public_amount,c.status,c.submitted_at,
      c.reviewed_at,c.review_reason
    from private.support_claims c join private.support_payment_methods m on m.id=c.method_id
    order by case when c.status='pending' then 0 else 1 end,
      c.submitted_at desc limit 100
  ) x),'[]'::jsonb)
 );
end $fn$;
revoke all on function private.admin_support_dashboard() from public,anon;
grant execute on function private.admin_support_dashboard() to authenticated;
create function public.admin_support_dashboard() returns jsonb
language sql security invoker set search_path='' as $fn$
 select private.admin_support_dashboard();
$fn$;
revoke all on function public.admin_support_dashboard() from public,anon;
grant execute on function public.admin_support_dashboard() to authenticated;

create function private.admin_review_support_claim(
 p_id uuid,p_status text,p_reason text
) returns void language plpgsql security definer set search_path='' as $fn$
declare c private.support_claims%rowtype;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_status not in ('verified','rejected')
 or length(btrim(coalesce(p_reason,''))) not between 8 and 500
 then raise exception 'Invalid decision or reason';end if;
 select * into c from private.support_claims where id=p_id for update;
 if not found or c.status<>'pending' then
  raise exception 'Claim no longer pending';end if;
 update private.support_claims set status=p_status,reviewed_at=now(),
  reviewed_by=auth.uid(),review_reason=btrim(p_reason) where id=p_id;
 insert into private.support_audit(actor_id,target_id,object_kind,action,reason)
 values(auth.uid(),p_id,'claim',p_status,btrim(p_reason));
end $fn$;
revoke all on function private.admin_review_support_claim(uuid,text,text) from public,anon;
grant execute on function private.admin_review_support_claim(uuid,text,text) to authenticated;
create function public.admin_review_support_claim(
 p_id uuid,p_status text,p_reason text
) returns void language sql security invoker set search_path='' as $fn$
 select private.admin_review_support_claim(p_id,p_status,p_reason);
$fn$;
revoke all on function public.admin_review_support_claim(uuid,text,text) from public,anon;
grant execute on function public.admin_review_support_claim(uuid,text,text) to authenticated;

create function private.admin_manage_support_method(
 p_action text,p_id uuid,p_label text,p_recipient text,p_identifier text,
 p_instructions text,p_enabled boolean,p_order integer,p_reason text
) returns uuid language plpgsql security definer set search_path='' as $fn$
declare v_id uuid;
begin
 if not private.is_admin() then raise insufficient_privilege;end if;
 if p_action not in ('add','update','disable') or
  length(btrim(coalesce(p_reason,''))) not between 8 and 500 then
  raise exception 'Invalid method action';end if;
 if p_action='disable' then
  update private.support_payment_methods set enabled=false,updated_at=now()
   where id=p_id returning id into v_id;
 else
  if length(btrim(coalesce(p_label,''))) not between 3 and 100
   or length(btrim(coalesce(p_recipient,''))) not between 3 and 120
   or length(btrim(coalesce(p_identifier,''))) not between 5 and 160
   or length(coalesce(p_instructions,''))>700
   or p_order not between -1000 and 1000
  then raise exception 'Invalid payment method details';end if;
  if p_action='add' then
   insert into private.support_payment_methods
    (label,recipient_name,payment_identifier,instructions,enabled,sort_order)
   values(btrim(p_label),btrim(p_recipient),btrim(p_identifier),
    btrim(coalesce(p_instructions,'')),coalesce(p_enabled,true),p_order)
   returning id into v_id;
  else
   update private.support_payment_methods set
    label=btrim(p_label),recipient_name=btrim(p_recipient),
    payment_identifier=btrim(p_identifier),instructions=btrim(coalesce(p_instructions,'')),
    enabled=coalesce(p_enabled,false),sort_order=p_order,updated_at=now()
   where id=p_id returning id into v_id;
  end if;
 end if;
 if v_id is null then raise exception 'Method unavailable';end if;
 insert into private.support_audit(actor_id,target_id,object_kind,action,reason)
 values(auth.uid(),v_id,'method',p_action,btrim(p_reason));
 return v_id;
end $fn$;
revoke all on function private.admin_manage_support_method(text,uuid,text,text,text,text,boolean,integer,text)
 from public,anon;
grant execute on function private.admin_manage_support_method(text,uuid,text,text,text,text,boolean,integer,text)
 to authenticated;
create function public.admin_manage_support_method(
 p_action text,p_id uuid,p_label text,p_recipient text,p_identifier text,
 p_instructions text,p_enabled boolean,p_order integer,p_reason text
) returns uuid language sql security invoker set search_path='' as $fn$
 select private.admin_manage_support_method(
  p_action,p_id,p_label,p_recipient,p_identifier,p_instructions,p_enabled,p_order,p_reason);
$fn$;
revoke all on function public.admin_manage_support_method(text,uuid,text,text,text,text,boolean,integer,text) from public,anon;
grant execute on function public.admin_manage_support_method(text,uuid,text,text,text,text,boolean,integer,text) to authenticated;
commit;