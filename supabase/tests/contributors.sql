-- Synthetic fixtures only; no real accounts, OTPs or data. All writes roll back.
begin;
insert into auth.users(id,email) values
('ca000000-0000-4000-8000-000000000001','applicant@example.test'),
('ca000000-0000-4000-8000-000000000002','peer@example.test'),
('ca000000-0000-4000-8000-000000000003','admin@example.test');
insert into auth.sessions(id,user_id) values
('cb000000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000001'),
('cb000000-0000-4000-8000-000000000002','ca000000-0000-4000-8000-000000000002'),
('cb000000-0000-4000-8000-000000000003','ca000000-0000-4000-8000-000000000001');
insert into private.approved_students(student_id,student_name,verified_email,email_verified_at,auth_user_id,account_status,department) values
('VIP-001','Alpha Student','applicant@example.test',now(),'ca000000-0000-4000-8000-000000000001','active','VIP One'),
('VIP-002','Beta Student','peer@example.test',now(),'ca000000-0000-4000-8000-000000000002','active','VIP Two');
update private.approved_students set semester=1, verification_status='verified', student_card_verified_at=now(),provisional_until=null where student_id in ('VIP-001','VIP-002');
insert into private.student_identities(user_id,student_id) values('ca000000-0000-4000-8000-000000000001','VIP-001'),('ca000000-0000-4000-8000-000000000002','VIP-002');
insert into private.student_sessions(session_id,user_id) values('cb000000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000001'),('cb000000-0000-4000-8000-000000000002','ca000000-0000-4000-8000-000000000002');
insert into public.staff_members(user_id,role) values('ca000000-0000-4000-8000-000000000003','admin');
insert into public.departments(id,name,slug) values('cc000000-0000-4000-8000-000000000001','VIP One','vip-one'),('cc000000-0000-4000-8000-000000000002','VIP Two','vip-two');
insert into public.subjects(id,department_id,semester,name,code) values('cd000000-0000-4000-8000-000000000001','cc000000-0000-4000-8000-000000000001',1,'VIP One','VIP1'),('cd000000-0000-4000-8000-000000000002','cc000000-0000-4000-8000-000000000002',1,'VIP Two','VIP2');
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$begin
 assert not private.is_staff();
 perform public.account_profile();
 perform public.apply_contributor('+923001234567','Own original notes');
 begin perform public.apply_contributor('+923001234567','Duplicate');raise exception 'Duplicate accepted';exception when raise_exception then assert sqlerrm<>'Duplicate accepted';end;
 begin perform public.review_contributor(gen_random_uuid(),'approved','pending','');raise exception 'Student approved';exception when insufficient_privilege then null;end;
 begin perform * from private.contributor_applications;raise exception 'Applications leaked';exception when insufficient_privilege then null;end;
 begin insert into public.staff_members(user_id,role,source) values(auth.uid(),'admin','legacy');raise exception 'Self elevation';exception when insufficient_privilege then null;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$declare a jsonb;begin
 a:=public.contributor_admin_list()->'applications'->0;
 assert a->>'student_name'='Alpha Student' and a->>'verified_email'='applicant@example.test','Identity not server-derived';
 perform public.review_contributor((a->>'id')::uuid,'under_review','pending','Reviewing notes');
 begin perform public.review_contributor((a->>'id')::uuid,'approved','pending','');raise exception 'Stale approval';exception when raise_exception then assert sqlerrm<>'Stale approval';end;
 perform public.review_contributor((a->>'id')::uuid,'approved','under_review','Approved');
 begin perform public.revoke_contributor(auth.uid(),'Remove admin');raise exception 'Admin revoked';exception when raise_exception then assert sqlerrm<>'Admin revoked';end;
end$$;
reset role;
-- Existing binding is allowed through the OTP broker after approval. Legacy
-- staff remain excluded and an unclaimed ID cannot capture their email.
do $$declare c jsonb;begin
 c:=public.begin_student_claim('VIP-001','vip-existing',null);
 assert public.student_claim_delivery((c->>'challenge')::uuid)->>'existing_user'='ca000000-0000-4000-8000-000000000001';
 assert public.attempt_student_challenge((c->>'challenge')::uuid)='applicant@example.test';
 assert public.complete_student_challenge((c->>'challenge')::uuid,'ca000000-0000-4000-8000-000000000001','cb000000-0000-4000-8000-000000000003'),'Promoted student cannot use OTP';
 assert not public.complete_student_challenge((c->>'challenge')::uuid,'ca000000-0000-4000-8000-000000000001','cb000000-0000-4000-8000-000000000003'),'OTP replay';
 c:=public.begin_student_claim('VIP-002','vip-staff-capture','admin@example.test');
 assert public.student_claim_delivery((c->>'challenge')::uuid)->>'email'='peer@example.test','Submitted email overrode verified binding';
end$$;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$declare draft uuid; scope jsonb;begin
 assert private.is_staff(),'Approval did not grant current session';
 scope:=public.contributor_upload_scope();
 if coalesce((scope->>'eligible')::boolean,false) is not true then
   raise exception 'Fixture contributor scope denied: %',scope;
 end if;
 draft:=public.create_note_draft('cd000000-0000-4000-8000-000000000001','Private VIP draft','',array[]::text[],array['Spoof Lecturer'],'Spoof Credit');
 assert (select contributor_name='Alpha Student' and cardinality(assigned_lecturer_names)=0 from public.notes where id=draft),'Untrusted draft credit or lecturer override accepted';
 begin update public.notes set status='published' where id=draft;raise exception 'Contributor published';exception when insufficient_privilege then null;end;
 assert (public.account_profile()->>'role')='contributor';
end$$;
reset role;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $$begin
 assert not exists(select 1 from public.notes where title='Private VIP draft'),'Peer read draft';
 update public.notes set title='Stolen draft' where title='Private VIP draft';assert not found,'Peer edited draft';
end$$;
reset role;
-- Historical cross-department fixture simulates administrator-owned publication.
-- A contributor must not gain cross-department upload permissions.
-- Multiple published notes/department + two page records per note. Counts are
-- per note, exclude draft/failed render, and a contributor can rank in both.
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000003',true);
insert into public.notes(id,subject_id,contributor_id,title) values
('ce000000-0000-4000-8000-000000000001','cd000000-0000-4000-8000-000000000001','ca000000-0000-4000-8000-000000000001','Published one'),
('ce000000-0000-4000-8000-000000000002','cd000000-0000-4000-8000-000000000002','ca000000-0000-4000-8000-000000000001','Published two');
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes)
select md5('vip-render-'||g)::uuid,('ce000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid,'ca000000-0000-4000-8000-000000000001',2,repeat('e',64),'ready',200 from generate_series(1,2)g;
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes)
select id,note_id,g,note_id::text||'/'||id::text||'/'||g||'.webp',100,100,100 from public.note_renders cross join generate_series(1,2)g;
update public.notes n set status='published',active_render_id=r.id from public.note_renders r where r.note_id=n.id;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$declare people jsonb; boards jsonb;begin
 people:=public.contributor_directory('Alpha');assert jsonb_array_length(people)=1;
 assert (people->0->>'notes')::int=2,'Double counting / draft counted';
 assert not (people->0 ?| array['user_id','student_id','verified_email','email','phone','avatar_path']),'Private data in directory';
 boards:=public.contributor_leaderboards();
 assert (select count(*) from jsonb_array_elements(boards)b cross join lateral jsonb_array_elements(b->'leaders')l where l->>'name'='Alpha Student' and l->>'notes'='1')=2,'Multi-department ranks';
 assert jsonb_array_length(public.contributor_directory('Alpha','cc000000-0000-4000-8000-000000000002'))=1;
 begin insert into storage.objects(bucket_id,name) values('avatars',auth.uid()::text||'/'||gen_random_uuid()||'.webp');raise exception 'Unvalidated upload allowed';exception when insufficient_privilege then null;end;
 assert not has_function_privilege('authenticated','public.commit_avatar(uuid,text,text)','execute');
end$$;
reset role;
-- Private own-photo and public-contributor visibility, CAS race protection.
do $$declare path text:='ca000000-0000-4000-8000-000000000001/cf000000-0000-4000-8000-000000000001.webp';begin
 assert public.commit_avatar('ca000000-0000-4000-8000-000000000001',null,path);
 assert not public.commit_avatar('ca000000-0000-4000-8000-000000000001',null,null),'Stale photo update accepted';
 insert into storage.objects(bucket_id,name) values('avatars',path);
end$$;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000002"}',true);
set local role authenticated;
do $$begin assert (select count(*) from storage.objects where bucket_id='avatars')=1,'Contributor photo not readable';end$$;
reset role;
-- A larger catalogue: top ten cap, deterministic ties, directory pagination,
-- future departments and private student photos.
-- Administrator creates the synthetic leaderboard records, not a contributor.
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000003',true);
insert into auth.users(id,email) select md5('vip-tie-user-'||g)::uuid,'tie-'||g||'@example.test' from generate_series(1,32)g;
insert into public.staff_members(user_id,role) select md5('vip-tie-user-'||g)::uuid,'contributor' from generate_series(1,32)g;
insert into public.notes(id,subject_id,contributor_id,title,contributor_name) select md5('vip-tie-note-'||g)::uuid,'cd000000-0000-4000-8000-000000000001',md5('vip-tie-user-'||g)::uuid,'Tie note '||g,'Tie Name' from generate_series(1,30)g;
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes) select md5('vip-tie-render-'||g)::uuid,md5('vip-tie-note-'||g)::uuid,md5('vip-tie-user-'||g)::uuid,1,repeat('f',64),'ready',100 from generate_series(1,30)g;
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes) select r.id,r.note_id,1,r.note_id::text||'/'||r.id::text||'/1.webp',100,100,100 from public.note_renders r where r.id in(select md5('vip-tie-render-'||g)::uuid from generate_series(1,30)g);
update public.notes n set status='published',active_render_id=r.id from public.note_renders r where r.note_id=n.id and n.contributor_name='Tie Name';
insert into public.departments(name,slug) values('VIP Future','vip-future');
insert into private.member_profiles(user_id) values('ca000000-0000-4000-8000-000000000002');
update private.member_profiles set avatar_path='ca000000-0000-4000-8000-000000000002/cf000000-0000-4000-8000-000000000002.webp' where user_id='ca000000-0000-4000-8000-000000000002';
insert into storage.objects(bucket_id,name) values('avatars','ca000000-0000-4000-8000-000000000002/cf000000-0000-4000-8000-000000000002.webp');
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$declare boards jsonb; ranks jsonb;begin
 boards:=public.contributor_leaderboards();
 select b->'leaders' into ranks from jsonb_array_elements(boards)b where b->>'name'='VIP One';
 assert jsonb_array_length(ranks)=10,'Top ten not capped';
 assert ranks= (select b->'leaders' from jsonb_array_elements(public.contributor_leaderboards())b where b->>'name'='VIP One'),'Ties not deterministic';
 assert not exists(select 1 from jsonb_array_elements(boards)b where b->>'name'='VIP Future'),'Empty department exposed';
 assert not exists(select 1 from jsonb_array_elements(public.contributor_directory())p where (p->>'notes')::int=0),'Contributor without published notes exposed';
 assert jsonb_array_length(public.contributor_directory())=25,'Directory sentinel missing';
 assert jsonb_array_length(public.contributor_directory('',null,'notes',2))>0,'Directory pagination';
 assert (select count(*) from storage.objects where bucket_id='avatars')=1,'Another student photo exposed';
 assert public.avatar_location((public.account_profile()->>'profile_id')::uuid) like auth.uid()::text||'/%';
 begin perform public.contributor_admin_history(auth.uid());raise exception 'Private history exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- Suspension removes contributor authorization even if a staff row exists.
update private.student_sessions set revoked_at=now() where session_id='cb000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000001"}',true);
set local role authenticated;
do $$begin assert not private.is_staff();assert not exists(select 1 from public.staff_members),'Revoked grant bypassed membership RLS';end$$;
reset role;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$begin perform public.revoke_contributor('ca000000-0000-4000-8000-000000000001','Permission withdrawn');assert jsonb_array_length(public.contributor_directory('Alpha'))=0;end$$;
reset role;
-- A different still-live student session retains reader access after revocation.
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000003"}',true);
set local role authenticated;
do $$begin
 assert private.is_student() and not private.is_staff();
 assert public.account_profile()->>'role'='student';
 perform public.apply_contributor('+923001234567','Retry after revocation');
 assert (select count(*) from jsonb_array_elements(public.my_applications()->'applications') x where x->>'status'='pending')=1,'Immediate reapplication after revocation failed';
end$$;
reset role;
do $$begin assert (select count(*) from public.notes where contributor_id='ca000000-0000-4000-8000-000000000001')=3,'Revocation deleted notes';end$$;
-- Rejection cooldown and controlled reapplication on the same existing identity.
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"cb000000-0000-4000-8000-000000000002"}',true);
set local role authenticated;
select public.apply_contributor('+923001234568','Original peer notes');
reset role;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$declare a jsonb;begin select value into a from jsonb_array_elements(public.contributor_admin_list(1,'all')->'applications') where value->>'user_id'='ca000000-0000-4000-8000-000000000002' and value->>'status'='pending' limit 1; assert a is not null,'Target student application missing'; perform public.review_contributor((a->>'id')::uuid,'rejected','pending','Please add examples');end$$;
reset role;
select set_config('request.jwt.claim.sub','ca000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$begin perform public.apply_contributor('+923001234568','Retry immediately after rejection');
 assert (select count(*) from jsonb_array_elements(public.my_applications()->'applications') x where x->>'status'='pending')=1,'Immediate reapplication after rejection failed';
 begin perform public.apply_contributor('+923001234568','Duplicate pending');raise exception 'Duplicate bypass';exception when raise_exception then assert sqlerrm<>'Duplicate bypass';end;
end$$;
reset role;
-- Pending submissions remain unique even without a seven-day cooldown.
reset role;
set local role anon;
do $$begin
 assert has_function_privilege('anon','public.contributor_directory(text,uuid,text,integer)','execute');
 assert jsonb_array_length(public.contributor_directory())>0,'Public contributor directory unavailable';
 assert not has_function_privilege('anon','public.avatar_location(uuid)','execute');
 assert not exists(select 1 from storage.objects where bucket_id='avatars'),'Anonymous photo leaked';
end$$;
reset role;
rollback;

