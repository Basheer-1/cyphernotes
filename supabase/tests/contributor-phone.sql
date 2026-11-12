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
rollback;