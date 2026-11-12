-- Public supporter aggregate and opt-in verified student directory.
-- No private donor identifiers, phones, email addresses or payment references
-- are ever returned to the public page.
begin;
create or replace function private.support_public_wall() returns jsonb
language sql stable security definer set search_path='' as $fn$
with confirmed as (
 select c.*
 from private.support_claims c
 where c.status='verified'
),
donor_counts as (
 select count(distinct coalesce(
   'student:'||c.user_id::text,
   'guest:'||coalesce(c.contact_phone,lower(c.guest_email),c.id::text)
 ))::integer as unique_count
 from confirmed c
),
student_directory as (
 select distinct on (c.user_id)
  d.student_name as name,
  d.department as department,
  c.reviewed_at as last_supported
 from confirmed c
 join private.approved_students d
   on d.auth_user_id=c.user_id
   and d.account_status='active'
   and d.verification_status='verified'
 where c.user_id is not null and c.public_name=true
 order by c.user_id,c.reviewed_at desc nulls last,c.id desc
)
select jsonb_build_object(
 'verified_count',(select count(*) from confirmed),
 'supporter_count',(select unique_count from donor_counts),
 'student_supporter_count',(
   select count(distinct c.user_id) from confirmed c where c.user_id is not null
 ),
 'student_supporters',coalesce((
   select jsonb_agg(x order by x.last_supported desc nulls last,x.name) from (
    select name,department,last_supported
    from student_directory order by last_supported desc nulls last,name limit 100
   ) x
 ),'[]'::jsonb),
 'recent',coalesce((select jsonb_agg(x) from (
  select donor_name as name,department,
    case when public_amount then amount_pkr end as amount,reviewed_at
  from confirmed where public_name
  order by reviewed_at desc nulls last,id desc limit 20
 ) x),'[]'::jsonb),
 'top',coalesce((select jsonb_agg(x) from (
  select (array_agg(donor_name order by reviewed_at desc,id desc))[1] as name,
    (array_agg(department order by reviewed_at desc,id desc))[1] as department,
    sum(amount_pkr) as total_amount,count(*) as contributions
  from confirmed where public_name and public_amount
  group by coalesce(user_id::text,lower(guest_email),'phone:'||contact_phone)
  order by sum(amount_pkr) desc limit 10
 ) x),'[]'::jsonb)
);
$fn$;
-- Public wrapper remains SECURITY INVOKER with the same JSON-only API.
commit;