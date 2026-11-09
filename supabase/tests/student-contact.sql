-- Synthetic local transaction only; no roster or real email.
begin;
insert into auth.users(id,email) values('f1000000-0000-4000-8000-000000000001','contact@example.test');
insert into auth.sessions(id,user_id) values('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name,verified_email,email_verified_at,auth_user_id,account_status)
values('CONTACT-001','Approved Contact Student','contact@example.test',now(),'f1000000-0000-4000-8000-000000000001','active');
insert into private.student_identities(user_id,student_id) values('f1000000-0000-4000-8000-000000000001','CONTACT-001');
insert into private.student_sessions(session_id,user_id,expires_at) values('f2000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000001',now()+interval '1 hour');
do $$begin
 assert not has_function_privilege('anon','public.send_student_contact_message(uuid,uuid,text,text,text,integer)','execute');
 assert not has_function_privilege('authenticated','public.send_student_contact_message(uuid,uuid,text,text,text,integer)','execute');
 assert public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000009','question','A subject','A sufficiently long issue.',4000)='unauthorized','Wrong session allowed';
 assert public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','A subject','A sufficiently long issue.',4000)='sent','Valid student send failed';
 assert exists(select 1 from public.contact_messages where student_id='CONTACT-001' and name='Approved Contact Student' and email='contact@example.test' and subject='A subject'),'Identity snapshot incorrect';
 assert public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','x','A sufficiently long issue.',4000)='invalid','Invalid subject allowed';
 perform public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','A subject','A sufficiently long issue.',4000);
 perform public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','A subject','A sufficiently long issue.',4000);
 assert public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','A subject','A sufficiently long issue.',4000)='rate_limited','Email limit bypassed';
end$$;
update private.student_sessions set revoked_at=now() where user_id='f1000000-0000-4000-8000-000000000001';
do $$begin assert public.send_student_contact_message('f1000000-0000-4000-8000-000000000001','f2000000-0000-4000-8000-000000000001','question','A subject','A sufficiently long issue.',4000)='unauthorized','Revoked session allowed';end$$;
rollback;
