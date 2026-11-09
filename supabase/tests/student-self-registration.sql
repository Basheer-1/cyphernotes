begin;
insert into auth.users(id,email) values
('d1000000-0000-4000-8000-000000000001','first@example.com'),('d1000000-0000-4000-8000-000000000002','second@example.com'),
('d1000000-0000-4000-8000-000000000003','contributor@example.com'),('d1000000-0000-4000-8000-000000000004','admin@example.com');
insert into public.staff_members(user_id,role) values('d1000000-0000-4000-8000-000000000003','contributor'),('d1000000-0000-4000-8000-000000000004','admin');
insert into auth.sessions(id,user_id) values('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001'),('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002'),('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000001');
select public.import_approved_students('[{"student_id":"00001","student_name":"Directory First","field_code":"CS"},{"student_id":"00002","student_name":"Directory Second","field_code":"IT"},{"student_id":"00003","student_name":"Unclaimed Example"}]');
do $$begin assert (select verified_email is null and email_verified_at is null and account_status='unclaimed' from private.approved_students where student_id='00001'),'Import bound email';end$$;
create temporary table candidate as select (public.begin_student_claim('00001','key-first','first@example.com')->>'challenge')::uuid id;
do $$begin
 assert (select verified_email is null from private.approved_students where student_id='00001'),'Send bound email early';
 assert public.student_claim_delivery((select id from candidate))->>'email'='first@example.com','First delivery target wrong';
 assert not public.complete_student_challenge((select id from candidate),'d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001'),'Completion without attempt';
 assert public.attempt_student_challenge((select id from candidate))='first@example.com';
 assert not public.complete_student_challenge((select id from candidate),'d1000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000002'),'Wrong mailbox identity accepted';
 assert public.complete_student_challenge((select id from candidate),'d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001'),'First valid claim failed';
 assert (select verified_email='first@example.com' and email_verified_at is not null and account_status='active' and auth_user_id='d1000000-0000-4000-8000-000000000001' from private.approved_students where student_id='00001'),'Atomic claim incomplete';
 assert not public.complete_student_challenge((select id from candidate),'d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001'),'Replay';
end$$;
-- Returning login ignores an alternate supplied destination.
create temporary table returning_login as select (public.begin_student_claim('00001','key-returning','second@example.com')->>'challenge')::uuid id;
do $$begin assert public.student_claim_delivery((select id from returning_login))->>'email'='first@example.com','Returning email overwritten';end$$;
-- Same verified email cannot claim a second ID, and staff email cannot enroll.
do $$declare c uuid;begin
 c:=(public.begin_student_claim('00002','duplicate-email','first@example.com')->>'challenge')::uuid;
 assert public.student_claim_delivery(c) is null,'Email claimed another ID';
 c:=(public.begin_student_claim('00002','staff-email','admin@example.com')->>'challenge')::uuid;
 assert public.student_claim_delivery(c) is null,'Staff enrolled as student';
 c:=(public.begin_student_claim('99999','unknown','second@example.com')->>'challenge')::uuid;
 assert public.student_claim_delivery(c) is null,'Unknown ID delivery';
end$$;
-- Competing verified attempts capture the same generation. Row lock + unique
-- constraints let only the first complete; the loser cannot overwrite it.
insert into private.student_challenges(id,student_id,lookup_key,registered_email,attempts,claim_generation) values
('d3000000-0000-4000-8000-000000000001','00002','race-a','second@example.com',1,0),
('d3000000-0000-4000-8000-000000000002','00002','race-b','first@example.com',1,0);
do $$begin
 assert public.complete_student_challenge('d3000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','d2000000-0000-4000-8000-000000000002');
 assert not public.complete_student_challenge('d3000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001'),'Competing claimant overwrote ID';
 assert (select verified_email from private.approved_students where student_id='00002')='second@example.com';
end$$;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"d2000000-0000-4000-8000-000000000001","user_metadata":{"role":"admin"}}',true);
set local role authenticated;
do $$begin
 assert private.is_student(),'Verified claim has no reader access';
 assert public.student_reader_profile()='Directory First','Greeting did not use directory';
 begin perform public.admin_student_status('00001');raise exception 'Student admin lookup';exception when insufficient_privilege then null;end;
 begin perform public.admin_manage_student('00001','reset','Unauthorized reset',1);raise exception 'Student reset';exception when insufficient_privilege then null;end;
 begin perform public.begin_student_claim('00003','untrusted','third@example.com');raise exception 'Direct broker execution';exception when insufficient_privilege then null;end;
 begin perform * from private.approved_students;raise exception 'Directory leak';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$begin begin perform public.admin_student_recovery_queue();raise exception 'Contributor recovery access';exception when insufficient_privilege then null;end;end$$;
reset role;
select public.request_student_recovery('00001','recovery-contact@example.com','Synthetic lost email request, no identity data.','request-key');
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $$begin
 assert jsonb_array_length(public.admin_student_recovery_queue())=1;
 assert public.admin_student_status('00001')->>'verified_email'='first@example.com';
 perform public.admin_manage_student('00001','suspend','Reviewed suspension',1);
end$$;
reset role;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$begin assert not private.is_student(),'Suspended student retained access';end$$;
reset role;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select public.admin_manage_student('00001','reactivate','Reviewed reactivation',2);
select public.admin_manage_student('00001','reset','Disputed claim reviewed',3);
reset role;
do $$begin
 assert (select account_status='suspended' and verified_email is null and email_verified_at is null from private.approved_students where student_id='00001'),'Reset reopened public claiming';
 assert not exists(select 1 from private.student_sessions where user_id='d1000000-0000-4000-8000-000000000001' and revoked_at is null),'Reset failed revocation';
end$$;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
select public.admin_manage_student('00001','recover','Independently reviewed recovery target',4,'first@example.com');
reset role;
create temporary table recovered as select (public.begin_student_claim('00001','recovery-code','attacker@example.com')->>'challenge')::uuid id;
do $$begin
 assert public.student_claim_delivery((select id from recovered))->>'email'='first@example.com','Recovery target overwritten';
 assert (select email_verified_at is null from private.approved_students where student_id='00001'),'Admin marked email verified';
 perform public.attempt_student_challenge((select id from recovered));
 assert public.complete_student_challenge((select id from recovered),'d1000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000003'),'Recovery OTP failed';
 assert (select count(*) from private.student_admin_events where student_id='00001')=4,'Admin audit incomplete';
end$$;
set local role anon;
do $$begin
 begin perform public.admin_student_status('00001');raise exception 'Anonymous admin status';exception when insufficient_privilege then null;end;
 begin perform public.student_claim_delivery(gen_random_uuid());raise exception 'Anonymous mailbox lookup';exception when insufficient_privilege then null;end;
 begin perform * from private.student_recovery_requests;raise exception 'Recovery request leak';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Reruns preserve claims/status and field codes; emails are rejected on import.
select public.import_approved_students('[{"student_id":"00001","student_name":"Directory First","field_code":"CS-UPDATED"}]');
do $$begin assert (select verified_email='first@example.com' and field_code='CS-UPDATED' from private.approved_students where student_id='00001'),'Roster erased claim';
 begin perform public.import_approved_students('[{"student_id":"00003","student_name":"Test","verified_email":"injected@example.com"}]');raise exception 'Import email injection';exception when raise_exception then assert sqlerrm='Roster imports cannot bind email';end;
end$$;
rollback;
