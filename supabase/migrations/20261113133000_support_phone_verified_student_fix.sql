-- Phone-only support claims. Logged-in visitors must have a verified Student Card.
begin;
alter table private.support_claims add column contact_phone text;
alter table private.support_claims add constraint support_contact_phone_format
 check(contact_phone is null or contact_phone ~ '^[+]923[0-9]{9}$');
alter table private.support_claims drop constraint guest_support_email;
alter table private.support_claims add constraint support_claim_identity
 check (user_id is not null or (guest_email is not null or contact_phone is not null));
create index support_claims_guest_phone_time on private.support_claims(contact_phone,submitted_at desc)
 where user_id is null;

-- Replace the old function with the same parameter types but a phone parameter.
drop function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean);
drop function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean);

create function private.submit_support_claim(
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
 if (select count(*) from private.support_claims
  where submitted_at>now()-interval '24 hours'
  and ((v_user is not null and user_id=v_user)
   or (v_user is null and contact_phone=v_phone)))>=3
  or (select count(*) from private.support_claims
   where submitted_at>now()-interval '1 hour')>=60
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
revoke all on function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) from public,anon;
grant execute on function private.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) to anon,authenticated;
create function public.submit_support_claim(
 p_method_id uuid,p_amount numeric,p_reference text,p_name text,p_phone text,
 p_note text default '',p_public_name boolean default false,p_public_amount boolean default false
) returns uuid language sql security invoker set search_path='' as $fn$
 select private.submit_support_claim(p_method_id,p_amount,p_reference,p_name,
  p_phone,p_note,p_public_name,p_public_amount);
$fn$;
revoke all on function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) from public;
grant execute on function public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean) to anon,authenticated;

-- Read only the current user's existing contributor contact, when one exists.
create function private.support_my_contact_phone() returns text
language sql stable security definer set search_path='' as $fn$
 select a.phone from private.contributor_applications a
 where a.user_id=auth.uid() and private.is_student_card_verified()
   and a.phone ~ '^[+]923[0-9]{9}$'
 order by a.updated_at desc,a.id desc limit 1;
$fn$;
revoke all on function private.support_my_contact_phone() from public,anon;
grant execute on function private.support_my_contact_phone() to authenticated;
create function public.support_my_contact_phone() returns text
language sql stable security invoker set search_path='' as $fn$
 select private.support_my_contact_phone();
$fn$;
revoke all on function public.support_my_contact_phone() from public,anon;
grant execute on function public.support_my_contact_phone() to authenticated;

-- Admin sees contact phone privately; no phone exposed on the Supporters Wall.
create or replace function private.admin_support_dashboard() returns jsonb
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
      c.donor_name,c.department,c.guest_email,c.contact_phone,c.amount_pkr,
      c.transfer_reference,c.donor_note,c.public_name,c.public_amount,
      c.status,c.submitted_at,c.reviewed_at,c.review_reason
    from private.support_claims c
    join private.support_payment_methods m on m.id=c.method_id
    order by case when c.status='pending' then 0 else 1 end,
      c.submitted_at desc limit 100
  ) x),'[]'::jsonb)
 );
end $fn$;

-- Preserve identity separation in public aggregate: guest phone groups
-- must not all collapse into one empty-email bucket.
create or replace function private.support_public_wall() returns jsonb
language sql stable security definer set search_path='' as $fn$
 select jsonb_build_object(
  'verified_count',(select count(*) from private.support_claims where status='verified'),
  'recent',coalesce((select jsonb_agg(x) from (
    select donor_name as name,department,
      case when public_amount then amount_pkr end as amount,reviewed_at
    from private.support_claims where status='verified' and public_name
    order by reviewed_at desc nulls last,id desc limit 20
  ) x),'[]'::jsonb),
  'top',coalesce((select jsonb_agg(x) from (
    select (array_agg(donor_name order by reviewed_at desc,id desc))[1] as name,
      (array_agg(department order by reviewed_at desc,id desc))[1] as department,
      sum(amount_pkr) as total_amount,count(*) as contributions
    from private.support_claims where status='verified' and public_name and public_amount
    group by coalesce(user_id::text,lower(guest_email),'phone:'||contact_phone)
    order by sum(amount_pkr) desc limit 10
  ) x),'[]'::jsonb)
 );
$fn$;
commit;