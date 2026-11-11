-- Synthetic students only. Runs inside transaction and rolls back.
begin;
insert into auth.users(id,email) values('f1000000-0000-4000-8000-000000000001','provisional@example.test');
insert into auth.sessions(id,user_id) values('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name,account_status,active)
values('TEST-CARD-001','Synthetic Student','unclaimed',true);
update private.approved_students set verified_email='provisional@example.test',
  email_verified_at=now(),auth_user_id='f1000000-0000-4000-8000-000000000001',account_status='active'
where student_id='TEST-CARD-001';
insert into private.student_identities(user_id,student_id)
values('f1000000-0000-4000-8000-000000000001','TEST-CARD-001');
insert into private.student_sessions(session_id,user_id)
values('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001');
do $$begin
 assert (select status='pending' and expires_at>started_at from private.student_card_verifications where student_id='TEST-CARD-001'),
 'New claim was not provisional';
end$$;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"f2000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$begin
 assert private.is_student(), 'Temporary account was not active';
 assert public.student_card_status()->>'status'='pending';
 assert (public.student_card_status()->>'can_upload')::boolean;
 assert not has_table_privilege('authenticated','private.student_card_verifications','select');
 assert not has_function_privilege('authenticated','private.expire_provisional_students()','execute');
end$$;
reset role;
update private.student_card_verifications set expires_at=now()-interval '1 minute'
where student_id='TEST-CARD-001';
set local role authenticated;
do $$begin
 assert not private.is_student(), 'Expired temporary account still authorized';
 assert not (public.student_card_status()->>'can_upload')::boolean;
end$$;
reset role;
select private.expire_provisional_students();
do $$begin
 assert (select status='expired' from private.student_card_verifications where student_id='TEST-CARD-001');
 assert (select verified_email is null and auth_user_id is null and account_status='suspended'
         from private.approved_students where student_id='TEST-CARD-001');
 assert not exists(select 1 from private.student_identities where student_id='TEST-CARD-001');
 assert not exists(select 1 from private.student_sessions where user_id='f1000000-0000-4000-8000-000000000001' and revoked_at is null);
end$$;
rollback;