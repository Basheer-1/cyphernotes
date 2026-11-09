begin;
insert into auth.users(id,email) values
('a1000000-0000-4000-8000-000000000001','student-one@example.com'),
('a1000000-0000-4000-8000-000000000002','student-two@example.com'),
('a1000000-0000-4000-8000-000000000003','contributor@example.com'),
('a1000000-0000-4000-8000-000000000004','admin@example.com');
insert into public.staff_members(user_id,role) values('a1000000-0000-4000-8000-000000000003','contributor'),('a1000000-0000-4000-8000-000000000004','admin');
insert into auth.sessions(id,user_id) values('b1000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001');
select public.import_approved_students('[{"student_id":"00001","student_name":"Example Student One","registered_email":"student-one@example.com","semester":"1"},{"student_id":"00002","student_name":"Example Student Two","registered_email":"student-two@example.com"}]','synthetic-operator-approval');
select public.bind_student_auth('00001','a1000000-0000-4000-8000-000000000001');
select public.bind_student_auth('00002','a1000000-0000-4000-8000-000000000002');
insert into public.departments(id,name,slug) values('c1000000-0000-4000-8000-000000000001','Synthetic department','synthetic-department');
insert into public.subjects(id,department_id,name,code,semester) values('c2000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','Synthetic subject','TEST1',1);
insert into public.notes(id,subject_id,contributor_id,title) values('c3000000-0000-4000-8000-000000000001','c2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','Published fixture'),('c3000000-0000-4000-8000-000000000002','c2000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003','Draft fixture');
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes) values('c4000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000003',1,repeat('a',64),'ready',100);
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes) values('c4000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000001',1,'c3000000-0000-4000-8000-000000000001/c4000000-0000-4000-8000-000000000001/1.webp',100,100,100);
update public.notes set status='published',active_render_id='c4000000-0000-4000-8000-000000000001' where title='Published fixture';
insert into storage.objects(bucket_id,name) values('notes','c3000000-0000-4000-8000-000000000001/document.pdf'),('note-pages','c3000000-0000-4000-8000-000000000001/c4000000-0000-4000-8000-000000000001/1.webp');
set local role anon;
do $$begin
 begin perform * from public.notes;raise exception 'Anonymous notes read';exception when insufficient_privilege then null;end;
 begin perform * from public.subjects;raise exception 'Anonymous catalogue read';exception when insufficient_privilege then null;end;
 begin perform * from public.browse_published_notes();raise exception 'Anonymous search';exception when insufficient_privilege then null;end;
 begin perform * from private.approved_students;raise exception 'Anonymous directory';exception when insufficient_privilege then null;end;
 begin perform public.begin_student_challenge('00001','attacker');raise exception 'Anonymous broker';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"b1000000-0000-4000-8000-000000000001","user_metadata":{"role":"admin"}}',true);
set local role authenticated;
do $$begin
 assert not private.is_student(),'Auth alone granted student access';
 assert (select count(*) from public.notes)=0,'Unverified notes leak';
 assert (select count(*) from public.browse_published_notes())=0,'Unverified search leak';
 begin perform * from private.approved_students;raise exception 'Authenticated directory';exception when insufficient_privilege then null;end;
 begin perform public.complete_student_challenge(gen_random_uuid(),auth.uid(),gen_random_uuid());raise exception 'Client grants access';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Broker-only routines: no OTP itself is stored in PostgreSQL.
create temporary table challenge as select (public.begin_student_challenge('00001','synthetic-key')->>'challenge')::uuid id;
do $$declare c uuid:=(select id from challenge);begin
 assert public.attempt_student_challenge(c)='student-one@example.com';
 assert not public.complete_student_challenge(c,'a1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000001'),'Wrong identity accepted';
 assert public.complete_student_challenge(c,'a1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001'),'Valid grant rejected';
 assert not public.complete_student_challenge(c,'a1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001'),'Replay accepted';
 assert public.attempt_student_challenge(c) is null,'Consumed challenge accepted';
end$$;
set local role authenticated;
do $$begin
 assert private.is_student(),'Verified student denied';
 assert public.student_reader_profile()='Example Student One','Greeting did not use directory';
 assert (select count(*) from public.notes)=1,'Draft leak or published denied';
 assert (select count(*) from public.browse_published_notes(p_query=>'fixture'))=1,'Search denied';
 assert (select count(*) from public.note_files)=0,'Original metadata leak';
 assert (select count(*) from storage.objects)=0,'Storage read leak';
 update public.subjects set name='Student edit';assert not found,'Student catalogue write';
 begin insert into public.notes(subject_id,contributor_id,title) values('c2000000-0000-4000-8000-000000000001',auth.uid(),'Forbidden');raise exception 'Student note insert';exception when insufficient_privilege then null;end;
 perform public.revoke_student_sessions(false);
 assert not private.is_student(),'Logout grant remained';
 assert (select count(*) from public.notes)=0,'Revoked read';
end$$;
reset role;
update private.student_sessions set revoked_at=null;
update private.approved_students set active=false where student_id='00001';
set local role authenticated;
do $$begin assert not private.is_student(),'Disabled student remained active';end$$;
reset role;
update private.approved_students set active=true where student_id='00001';
update auth.sessions set not_after=now()-interval '1 second';
set local role authenticated;
do $$begin assert not private.is_student(),'Provider session expiry ignored';end$$;
reset role;
update auth.sessions set not_after=null;
update auth.users set banned_until=now()+interval '1 day' where id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$begin assert not private.is_student(),'Banned Auth user retained access';end$$;
reset role;
update auth.users set banned_until=null where id='a1000000-0000-4000-8000-000000000001';
update auth.users set email='changed@example.com' where id='a1000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$begin assert not private.is_student(),'Changed email retained identity';end$$;
reset role;
update auth.users set email='student-one@example.com' where id='a1000000-0000-4000-8000-000000000001';
update private.student_sessions set revoked_at=null,expires_at=now()-interval '1 second';
set local role authenticated;
do $$begin assert not private.is_student(),'Expired session remained';end$$;
reset role;
update private.student_sessions set expires_at=now()+interval '1 day';
insert into auth.sessions(id,user_id) values('b1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001');
insert into private.student_sessions(session_id,user_id) values('b1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001');
set local role authenticated;
select public.revoke_student_sessions(true);
reset role;
do $$begin assert not exists(select 1 from private.student_sessions where revoked_at is null),'All-device logout left a grant';end$$;
update private.student_sessions set revoked_at=null;
delete from auth.sessions;
set local role authenticated;
do $$begin assert not private.is_student(),'Revoked Auth session remained';end$$;
reset role;
-- Six attempts and five-minute expiry; disabled directory revokes grants immediately.
create temporary table challenge_two as select (public.begin_student_challenge('00002','synthetic-key-two')->>'challenge')::uuid id;
do $$declare i integer;c uuid:=(select id from challenge_two);begin
 for i in 1..6 loop assert public.attempt_student_challenge(c)='student-two@example.com';end loop;
 assert public.attempt_student_challenge(c) is null,'Attempt limit not enforced';
end$$;
update private.student_challenges set attempts=0,created_at=now()-interval '6 minutes' where id=(select id from challenge_two);
do $$begin assert public.attempt_student_challenge((select id from challenge_two)) is null,'Expired OTP challenge';end$$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$begin assert (select count(*) from public.notes)=2,'Contributor lost own drafts'; assert private.can_read_education(),'Staff access lost';end$$;
reset role;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $$begin assert private.is_admin(),'Admin lost role';assert (select count(*) from public.notes)=2,'Admin lost notes';end$$;
reset role;
-- Resend cooldown cannot invalidate a usable challenge; global caps bound even unknown-ID floods.
do $$declare first_id uuid;again_id uuid; i integer; c uuid;begin
 first_id:=(public.begin_student_challenge('00002','cooldown-test')->>'challenge')::uuid;
 again_id:=(public.begin_student_challenge('00002','cooldown-test')->>'challenge')::uuid;
 assert exists(select 1 from private.student_challenges where id=first_id and not consumed),'Cooldown invalidated original';
 assert not exists(select 1 from private.student_challenges where id=again_id),'Cooldown allowed resend';
 for i in 1..65 loop perform public.begin_student_challenge('UNKNOWN-'||i,'unknown-key-'||i);end loop;
 assert (select count(*) from private.student_challenges)<65,'Global send storage cap exceeded';
 assert (public.begin_student_challenge('00002','after-global')->>'email') is null,'Global send limit ignored';
 begin perform public.import_approved_students('[{"student_id":"00001","student_name":"Example","registered_email":"other@example.com"}]','fake-change');raise exception 'Email association overwritten';exception when raise_exception then assert sqlerrm='Email reauthorization required';end;
end$$;
rollback;
