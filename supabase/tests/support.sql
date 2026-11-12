-- Rolled-back private support receipt regression tests.
begin;
insert into auth.users(id,email) values
('fb800000-0000-4000-8000-000000000001','support-admin-fixture@example.test');
insert into public.staff_members(user_id,role,source) values
('fb800000-0000-4000-8000-000000000001','admin','legacy');

set local role anon;
do $test$
declare p text;
begin
 assert jsonb_array_length(public.support_enabled_methods()) >= 1,'No payment method';
 assert not has_function_privilege('anon',
  'public.submit_support_claim(uuid,numeric,text,text,text,text,boolean,boolean)','execute'),
  'Obsolete transaction reference API remains public';
 assert not has_function_privilege('anon','public.admin_support_dashboard()','execute'),
  'Public admin dashboard leaked';
 assert not has_function_privilege('anon','public.reserve_support_proof_claim(uuid,numeric,text,text,text,boolean,boolean,text)','execute'), 'Old reservation RPC remains exposed';
 assert not has_function_privilege('anon','public.admin_support_proof_path(uuid)','execute'),
  'Private receipt path leaked';
 p:='cefa42a0-660c-42d6-96d5-619727c11b10.png';
 perform public.reserve_support_proof_claim_v2(
   (select (value->>'id')::uuid from jsonb_array_elements(public.support_enabled_methods()) limit 1),
   100,'Fixture Donor','03001234567','',true,true,p);
 insert into storage.objects(bucket_id,name,metadata)
 values('support-receipts',p,'{}'::jsonb);
 perform public.finalize_support_proof_v2(p);
 assert jsonb_array_length(public.support_public_wall()->'recent')=0,
  'Pending claims leaked to public wall';
end $test$;
reset role;
do $test$
begin
 assert (select c.proof_ready and c.contact_phone='+923001234567'
  from private.support_claims c where c.donor_name='Fixture Donor'),
  'Guest phone normalization or receipt finalization failed';
end $test$;

-- Admin reviews an uploaded receipt but approves only after reconciling real bank credit.
select set_config('request.jwt.claim.sub','fb800000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $test$
declare v_id uuid;
begin
 select (x->>'id')::uuid into v_id
 from jsonb_array_elements(public.admin_support_dashboard()->'claims') x
 where x->>'donor_name'='Fixture Donor';
 assert v_id is not null,'Completed guest receipt missing from admin queue';
 assert public.admin_support_proof_path(v_id) is not null,'Admin cannot access receipt';
 perform public.admin_review_support_claim(v_id,'verified',
  'Synthetic bank reconciliation test, not an actual transfer.');
end $test$;
reset role;
set local role anon;
do $test$
declare v jsonb;
begin
 v:=public.support_public_wall();
 assert jsonb_array_length(v->'recent')=1,'Opt-in verified supporter missing';
 assert v->'recent'->0->>'name'='Fixture Donor','Public supporter name incorrect';
 assert (v::text not like '%03001234567%'),'Phone leaked to wall';
 assert (v::text not like '%39406b79%'),'Proof path leaked to wall';
end $test$;
reset role;

-- Verified-student identity must always come from the approved student directory.
insert into auth.users(id,email) values
('fb810000-0000-4000-8000-000000000001','verified-support-qa@example.test');
insert into auth.sessions(id,user_id) values
('fb810000-0000-4000-8000-000000000002','fb810000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name)
values('SUPPORT-QA-001','Verified Support Fixture');
update private.approved_students set verified_email='verified-support-qa@example.test',
email_verified_at=now(),auth_user_id='fb810000-0000-4000-8000-000000000001',
account_status='active' where student_id='SUPPORT-QA-001';
update private.approved_students set verification_status='verified',
student_card_verified_at=now(),provisional_until=null where student_id='SUPPORT-QA-001';
insert into private.student_identities(user_id,student_id)
values('fb810000-0000-4000-8000-000000000001','SUPPORT-QA-001');
insert into private.student_sessions(session_id,user_id)
values('fb810000-0000-4000-8000-000000000002','fb810000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','fb810000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fb810000-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $test$
declare p text;
begin
 assert private.is_student_card_verified(),'Student fixture is not verified';
 p:='0e0b6f74-08d4-4a4a-80f8-148e4a69d41c.jpg';
 perform public.reserve_support_proof_claim_v2(
  (select (value->>'id')::uuid from jsonb_array_elements(public.support_enabled_methods()) limit 1),
  50,'Spoofed Guest Alias','03009998888','Verified student synthetic receipt',true,false,p);
 insert into storage.objects(bucket_id,name,metadata)
 values('support-receipts',p,'{}'::jsonb);
 perform public.finalize_support_proof_v2(p);
end $test$;
reset role;
do $test$
begin
 assert (select c.proof_ready and c.donor_name='Verified Support Fixture'
  and c.student_id='SUPPORT-QA-001' and c.guest_email is null
  and c.user_id='fb810000-0000-4000-8000-000000000001'
  from private.support_claims c where c.donor_note='Verified student synthetic receipt'),
  'Verified donor identity was not bound to student directory';
end $test$;

-- Public directory must deduplicate a student's multiple verified contributions
-- and expose only their verified name/department with explicit consent.
select set_config('request.jwt.claim.sub','fb800000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $test$
declare v_id uuid;
begin
 select (x->>'id')::uuid into v_id
 from jsonb_array_elements(public.admin_support_dashboard()->'claims') x
 where x->>'donor_note'='Verified student synthetic receipt';
 assert v_id is not null,'Student receipt missing from admin queue';
 perform public.admin_review_support_claim(v_id,'verified',
  'Synthetic confirmed bank transaction for rolled back test');
end $test$;
reset role;
-- Second verified contribution from the same student is private and should
-- increment contributions, not unique supporters or public name entries.
insert into private.support_claims(
 method_id,user_id,student_id,donor_name,department,contact_phone,
 amount_pkr,transfer_reference,donor_note,public_name,public_amount,status
) select id,'fb810000-0000-4000-8000-000000000001',
 'SUPPORT-QA-001','Verified Support Fixture',null,
 '+923001119999',25,gen_random_uuid()::text,'Private second claim',
 false,false,'verified'
 from private.support_payment_methods limit 1;
set local role anon;
do $test$
declare v jsonb;
begin
 v:=public.support_public_wall();
 assert (v->>'verified_count')::int=3,'Contribution total incorrect';
 assert (v->>'supporter_count')::int=2,'Unique supporter count incorrect';
 assert (v->>'student_supporter_count')::int=1,'Student count incorrect';
 assert jsonb_array_length(v->'student_supporters')=1,'Expected exactly one opted-in student';
 assert v->'student_supporters'->0->>'name'='Verified Support Fixture',
  'Public directory did not use approved student name';
 assert v::text not like '%SUPPORT-QA-001%','Student ID exposed publicly';
 assert v::text not like '%03009998888%','Private phone exposed publicly';
 assert v::text not like '%verified-support-qa@example.test%','Email exposed publicly';
end $test$;
reset role;
-- Admin opt-out must update public recognition without deleting the payment claim.
select set_config('request.jwt.claim.sub','fb800000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $test$
declare v_id uuid;
begin
 select (x->>'id')::uuid into v_id
 from jsonb_array_elements(public.admin_support_dashboard()->'claims') x
 where x->>'donor_name'='Fixture Donor';
 perform public.admin_change_support_visibility(v_id,false,false,
  'Synthetic donor requested private recognition');
end $test$;
reset role;
set local role anon;
do $test$ begin
 assert (public.support_public_wall()::text not like '%Fixture Donor%'),
  'Privacy opt-out did not hide donor';
end $test$;
reset role;
rollback;
