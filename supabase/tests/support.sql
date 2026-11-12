-- Test voluntary-support claims, privacy, verification and admin-only controls.
-- Every fixture and payment remains inside a rolled-back transaction.
begin;
insert into auth.users(id,email) values
('fb800000-0000-4000-8000-000000000001','support-admin-fixture@example.test');
insert into public.staff_members(user_id,role,source) values
('fb800000-0000-4000-8000-000000000001','admin','legacy');
set local role anon;
do $test$
begin
 assert jsonb_array_length(public.support_enabled_methods())>=1,'No public payment method';
 assert not has_function_privilege('anon','public.admin_support_dashboard()','execute'),
  'Public access to admin support data';
 assert not has_function_privilege('anon','public.admin_review_support_claim(uuid,text,text)','execute'),
  'Guest admin review permission leaked';
end $test$;
select public.submit_support_claim(
  (select (value->>'id')::uuid from jsonb_array_elements(public.support_enabled_methods()) limit 1),
  100,'SYNTHETIC-QA-TRANSFER-001','Fixture Donor','fixture-donor@example.test',
  'Synthetic verification test',true,true);
do $test$
begin
 assert jsonb_array_length(public.support_public_wall()->'recent')=0,
  'Pending claims leaked to public wall';
end $test$;
reset role;
select set_config('request.jwt.claim.sub','fb800000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $test$
declare v_id uuid;
begin
 assert jsonb_array_length(public.admin_support_dashboard()->'claims')>=1,
  'Admin support queue unavailable';
 select (x->>'id')::uuid into v_id
 from jsonb_array_elements(public.admin_support_dashboard()->'claims') x
 where x->>'transfer_reference'='SYNTHETIC-QA-TRANSFER-001';
 assert v_id is not null,'Fixture support claim not found';
 perform public.admin_review_support_claim(v_id,'verified',
  'Synthetic bank reconciliation test, not an actual transfer.');
end $test$;
reset role;
set local role anon;
do $test$
declare v jsonb;
begin
 v:=public.support_public_wall();
 assert jsonb_array_length(v->'recent')=1,'Confirmed opted-in contributor missing';
 assert v->'recent'->0->>'name'='Fixture Donor','Supporter name wrong';
 assert (v::text not like '%fixture-donor@example.test%'),'Guest email leaked';
 assert (v::text not like '%SYNTHETIC-QA-TRANSFER-001%'),'Bank reference leaked';
end $test$;
reset role;

-- Verified student submissions must use trusted directory identity, ignoring
-- all donor-name and guest-email values supplied by the browser.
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
student_card_verified_at=now(),provisional_until=null
where student_id='SUPPORT-QA-001';
insert into private.student_identities(user_id,student_id)
values('fb810000-0000-4000-8000-000000000001','SUPPORT-QA-001');
insert into private.student_sessions(session_id,user_id)
values('fb810000-0000-4000-8000-000000000002','fb810000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','fb810000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fb810000-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $test$begin
 assert private.is_student_card_verified(),'QA account is not approved';
end $test$;
select public.submit_support_claim(
 (select (value->>'id')::uuid from jsonb_array_elements(public.support_enabled_methods()) limit 1),
 50,'SYNTHETIC-QA-VERIFIED-002','Untrusted Form Alias','form-alias@example.test',
 'Synthetic student claim',true,false);
reset role;
do $test$begin
 assert (select donor_name='Verified Support Fixture'
   and student_id='SUPPORT-QA-001'
   and guest_email is null
   and user_id='fb810000-0000-4000-8000-000000000001'
   from private.support_claims
   where transfer_reference='SYNTHETIC-QA-VERIFIED-002'),
 'Verified student form unexpectedly overrode directory identity';
end $test$;

-- Admin can honor a privacy opt-out without deleting reconciliation records.
select set_config('request.jwt.claim.sub','fb800000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $test$
declare v_id uuid;
begin
 select (x->>'id')::uuid into v_id
 from jsonb_array_elements(public.admin_support_dashboard()->'claims') x
 where x->>'transfer_reference'='SYNTHETIC-QA-TRANSFER-001';
 perform public.admin_change_support_visibility(v_id,false,false,
  'Synthetic donor requested private recognition');
end $test$;
reset role;
set local role anon;
do $test$begin
 assert jsonb_array_length(public.support_public_wall()->'recent')=0,
  'Privacy opt-out did not remove donor from public wall';
end $test$;
reset role;
rollback;