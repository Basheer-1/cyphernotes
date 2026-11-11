-- Isolated synthetic identity upgrade assertions. All data rolled back.
begin;
insert into auth.users(id,email) values
 ('fc600000-0000-4000-8000-000000000001','identity-student@example.test'),
 ('fc600000-0000-4000-8000-000000000002','identity-admin@example.test');
insert into auth.sessions(id,user_id) values
 ('fc600000-0000-4000-8000-000000000003','fc600000-0000-4000-8000-000000000001'),
 ('fc600000-0000-4000-8000-000000000004','fc600000-0000-4000-8000-000000000002');
insert into public.staff_members(user_id,role,source)
 values('fc600000-0000-4000-8000-000000000002','admin','legacy');
insert into private.approved_students(student_id,student_name)
 values('IDENTITY-TEST','Test-Only Student');
update private.approved_students set verified_email='identity-student@example.test',
 email_verified_at=now(),
 auth_user_id='fc600000-0000-4000-8000-000000000001',
 account_status='active' where student_id='IDENTITY-TEST';
insert into private.student_identities(user_id,student_id)
 values('fc600000-0000-4000-8000-000000000001','IDENTITY-TEST');
insert into private.student_sessions(session_id,user_id)
 values('fc600000-0000-4000-8000-000000000003','fc600000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000003"}',true);
set local role authenticated;
do $test$begin
 assert private.is_student(),'Provisional student must retain 72h reading access';
 assert not (public.forum_status()->>'can_post')::boolean,'Unverified forum post allowed';
 begin
  perform public.apply_contributor('+923001234567','Test-only submission');
  raise exception 'Unverified contributor application accepted';
 exception when insufficient_privilege then null;end;
end$test$;
insert into storage.objects(bucket_id,name) values
 ('student-cards','fc600000-0000-4000-8000-000000000001/fc600000-0000-4000-8000-000000000005.jpg');
select public.submit_student_card(
 'fc600000-0000-4000-8000-000000000001/fc600000-0000-4000-8000-000000000005.jpg',
 'image/jpeg');
reset role;
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000004"}',true);
set local role authenticated;
select public.admin_review_student_card('IDENTITY-TEST',0,'rejected','Wrong Student Card, please resubmit');
reset role;
do $test$begin
 assert (select active and account_status='active' and verification_status='pending'
  from private.approved_students where student_id='IDENTITY-TEST'),
  'Card correction incorrectly suspended student';
 assert not exists(select 1 from private.student_card_submissions where student_id='IDENTITY-TEST'),
  'Rejected request must permit a fresh submission';
 assert exists(select 1 from private.student_card_review_history where student_id='IDENTITY-TEST'),
  'Rejected card evidence must be archived privately';
end$test$;
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000003"}',true);
set local role authenticated;
do $test$begin
 assert private.can_upload_student_card('fc600000-0000-4000-8000-000000000001/fc600000-0000-4000-8000-000000000006.jpg'),
 'Retained rejected image must not block new upload';
end$test$;
insert into storage.objects(bucket_id,name) values
 ('student-cards','fc600000-0000-4000-8000-000000000001/fc600000-0000-4000-8000-000000000006.jpg');
select public.submit_student_card(
 'fc600000-0000-4000-8000-000000000001/fc600000-0000-4000-8000-000000000006.jpg','image/jpeg');
reset role;
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000004"}',true);
set local role authenticated;
select public.admin_review_student_card('IDENTITY-TEST',0,'approved','Student independently verified');
reset role;
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000003"}',true);
set local role authenticated;
do $test$begin
 assert (public.forum_status()->>'can_post')::boolean,'Verified forum posting denied';
 assert (public.my_member_notifications()->>'unread')::integer>=2,'Verification notifications missing';
 assert not has_function_privilege('anon','public.my_member_notifications()','execute'),
 'Guest notification leak';
end$test$;
reset role;
select set_config('request.jwt.claim.sub','fc600000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"fc600000-0000-4000-8000-000000000004"}',true);
set local role authenticated;
select public.admin_manage_student('IDENTITY-TEST','release',
 'Independent evidence checked; release prior association',0,null);
reset role;
do $test$begin
 assert (select account_status='unclaimed' and verification_status='unclaimed'
  and auth_user_id is null and verified_email is null and active
  from private.approved_students where student_id='IDENTITY-TEST'),
 'Admin fresh-release failed';
end$test$;
rollback;
