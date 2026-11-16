-- Synthetic, local-only fixtures. Everything rolls back.
begin;
insert into auth.users(id,email) values
('fa000000-0000-4000-8000-000000000001','profile@example.test'),
('fa000000-0000-4000-8000-000000000002','staff@example.test');
insert into auth.sessions(id,user_id) values('fb000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name,verified_email,email_verified_at,auth_user_id,account_status)
values('UI-001','Approved Example','profile@example.test',now(),'fa000000-0000-4000-8000-000000000001','active');
insert into private.student_identities(user_id,student_id) values('fa000000-0000-4000-8000-000000000001','UI-001');
insert into private.student_sessions(session_id,user_id,expires_at) values('fb000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into public.staff_members(user_id,role) values('fa000000-0000-4000-8000-000000000002','admin');
-- Fixture setup requires an authorized actor under the current note-subject trigger.
select set_config('request.jwt.claim.sub','fa000000-0000-4000-8000-000000000002',true);
insert into public.departments(id,name,slug) values('fc000000-0000-4000-8000-000000000001','UI Department','ui-fixture');
insert into public.subjects(id,department_id,name,code,semester,lecturer_names) values('fd000000-0000-4000-8000-000000000001','fc000000-0000-4000-8000-000000000001','Fixture Subject','UI101',1,array['Catalogue Alpha','Catalogue Beta']);
insert into public.notes(id,subject_id,contributor_id,title,lecturer_names,assigned_lecturer_names) values
('fe000000-0000-4000-8000-000000000001','fd000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000002','Inherited fixture',array['Legacy untouched'],'{}'),
('fe000000-0000-4000-8000-000000000002','fd000000-0000-4000-8000-000000000001','fa000000-0000-4000-8000-000000000002','Assigned fixture','{}',array['Assigned Gamma']);
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes)
select md5('ui-render-'||g)::uuid,('fe000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid,'fa000000-0000-4000-8000-000000000002',1,repeat('e',64),'ready',100 from generate_series(1,2)g;
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes)
select id,note_id,1,note_id::text||'/'||id::text||'/1.webp',100,100,100 from public.note_renders;
update public.notes n set status='published',active_render_id=r.id from public.note_renders r where r.note_id=n.id;
select set_config('request.jwt.claim.sub','fa000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"fb000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$begin
 assert public.current_student_profile()->>'student_name'='Approved Example';
 assert public.current_student_profile()->>'verified_email'='profile@example.test';
 assert (select count(*) from jsonb_object_keys(public.current_student_profile()))=4;
 assert (select count(*) from public.browse_published_notes('',null,1,null,1,'recent',12,'catalogue alpha'))=1,'Lecturer filter';
 assert (select count(*) from public.browse_published_notes('Gamma',null,null,null,1,'relevance',12,null))=1,'Lecturer full-text search';
 assert (select count(*) from public.browse_published_notes('',null,2,null,1,'recent',12,'Catalogue Alpha'))=0,'Combined filter ignored';
 assert (select count(*) from public.browse_published_notes())=2,'Legacy browse signature';
 assert (select count(*) from public.reader_lecturers())=3,'Lecturer directory';
 update public.notes set assigned_lecturer_names=array['Spoofed'] where id='fe000000-0000-4000-8000-000000000001';
 assert not found,'Student edited assignment';
 begin perform * from private.approved_students;raise exception 'Directory exposed';exception when insufficient_privilege then null;end;
end$$;

reset role;
create temporary table previous_times as select id,updated_at from public.notes;
update public.subjects set lecturer_names=array['Catalogue Delta'] where id='fd000000-0000-4000-8000-000000000001';
do $$begin
 assert not exists(select 1 from public.notes n join previous_times p using(id) where n.updated_at<>p.updated_at),'Search refresh changed editorial time';
 assert (select lecturer_names=array['Legacy untouched'] from public.notes where id='fe000000-0000-4000-8000-000000000001'),'Legacy data changed';
end$$;
set local role authenticated;
do $$begin
 assert (select count(*) from public.browse_published_notes('Delta',null,null,null,1,'relevance',12,null))=1,'Catalogue refresh stale';
 assert (select count(*) from public.browse_published_notes('Gamma',null,null,null,1,'relevance',12,null))=1,'Override lost on catalogue edit';
end$$;
reset role;
update private.student_sessions set revoked_at=now() where user_id='fa000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$begin
 assert public.current_student_profile() is null,'Revoked profile leaked';
 assert (select count(*) from public.browse_published_notes('',null,null,null,1,'recent',12,null))=2,'Public published search unavailable after revocation';
 assert (select count(*) from public.reader_lecturers())=2,'Public lecturer directory unavailable after revocation';
end$$;
reset role;
select set_config('request.jwt.claim.sub','fa000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$declare draft uuid;begin
 assert public.current_student_profile() is null,'Staff could impersonate student profile';
 draft:=public.create_note_draft('fd000000-0000-4000-8000-000000000001','Assigned draft','','{}',array['Staff Lecturer'],'');
 assert (select cardinality(assigned_lecturer_names)=0 from public.notes where id=draft),'Draft did not inherit catalogue lecturers';
 update public.notes set assigned_lecturer_names=array['Edited Lecturer'] where id=draft;
 assert (select assigned_lecturer_names=array['Edited Lecturer'] from public.notes where id=draft),'Draft assignment edit failed';
end$$;
reset role;
set local role anon;
do $$begin
 assert not has_function_privilege('anon','public.current_student_profile()','execute');
 assert has_function_privilege('anon','public.reader_lecturers()','execute');
 assert has_function_privilege('anon','public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer,text)','execute');
 assert (select count(*) from public.browse_published_notes())=2,'Published notes unavailable to guests';
 begin perform public.current_student_profile();raise exception 'Anonymous profile access';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
