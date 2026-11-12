-- Synthetic contributor contact uniqueness tests. All writes rolled back.
begin;
insert into auth.users(id,email) values
('f7000000-0000-4000-8000-000000000001','uniquephone1@example.test'),
('f7000000-0000-4000-8000-000000000002','uniquephone2@example.test');
insert into private.contributor_applications(user_id,student_id,student_name,verified_email,phone,status)
values('f7000000-0000-4000-8000-000000000001','PHONE-ONE','Test Phone One','uniquephone1@example.test','+923009998888','rejected');
do $test$begin
 begin
  insert into private.contributor_applications(user_id,student_id,student_name,verified_email,phone,status)
  values('f7000000-0000-4000-8000-000000000002','PHONE-TWO','Test Phone Two','uniquephone2@example.test','+923009998888','rejected');
  raise exception 'Duplicate contact number accepted';
 exception when unique_violation then null;end;
end$test$;
insert into private.contributor_applications(user_id,student_id,student_name,verified_email,phone,status)
values('f7000000-0000-4000-8000-000000000001','PHONE-ONE','Test Phone One','uniquephone1@example.test','+923009998888','rejected');
do $test$begin
 assert (select count(*) from private.contributor_applications where phone='+923009998888')=1,
 'Old phone association not cleared when same student reapplied';
 assert (select count(*) from private.contributor_applications where user_id='f7000000-0000-4000-8000-000000000001')=2,
 'Historical applications lost';
 assert not has_function_privilege('anon','public.update_my_contributor_phone(text)','execute'),
 'Guest contact update leaked';
end$test$;

-- Account-bound current-phone confirmation: only current verified caller may
-- change their own contact, and the old direct RPC must be inaccessible.
insert into auth.sessions(id,user_id) values
('f8000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name,verified_email,email_verified_at,auth_user_id,account_status)
values('PHONE-ONE','Test Phone One','uniquephone1@example.test',now(),'f7000000-0000-4000-8000-000000000001','active');
update private.approved_students
set verification_status='verified',student_card_verified_at=now(),provisional_until=null
where student_id='PHONE-ONE';
insert into private.student_identities(user_id,student_id)
values('f7000000-0000-4000-8000-000000000001','PHONE-ONE');
insert into private.student_sessions(session_id,user_id)
values('f8000000-0000-4000-8000-000000000001','f7000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','f7000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"f8000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $test$begin
 assert not has_function_privilege('authenticated','public.update_my_contributor_phone(text)','execute'),
 'Old phone update bypass still accessible';
 assert has_function_privilege('authenticated','public.update_my_contributor_phone(text,text)','execute'),
 'New phone confirmation unavailable';
 begin
   perform public.update_my_contributor_phone('+923007777777','+923001111111');
   raise exception 'Incorrect previous number accepted';
 exception when sqlstate 'P0001' then
   if sqlerrm='Incorrect previous number accepted' then raise;end if;
 end;
 perform public.update_my_contributor_phone('+923007777777','+923009998888');
 assert (select count(*) from private.contributor_applications
   where user_id=auth.uid() and phone='+923007777777')=1,
  'Valid previous phone confirmation did not update';
end$test$;
reset role;
rollback;