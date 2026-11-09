-- Isolated fixtures only; every record is rolled back.
begin;
insert into auth.users(id) values ('91000000-0000-4000-8000-000000000001'),('91000000-0000-4000-8000-000000000002'),('91000000-0000-4000-8000-000000000003');
insert into public.staff_members(user_id,role) values ('91000000-0000-4000-8000-000000000001','admin'),('91000000-0000-4000-8000-000000000002','contributor'),('91000000-0000-4000-8000-000000000003','contributor');
insert into public.departments(id,name,slug) values('92000000-0000-4000-8000-000000000001','Attribution test','attribution-test');
insert into public.subjects(id,department_id,name,code,semester) values('93000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000001','Attribution course','AT1',1);
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select public.create_note_draft('93000000-0000-4000-8000-000000000001','Credit draft','',array[]::text[],array['Lecturer One','Lecturer Two'],'Public Student');
do $$ begin
 assert (select lecturer_names from public.notes where title='Credit draft')=array['Lecturer One','Lecturer Two'];
 assert (select contributor_name from public.notes where title='Credit draft')='Public Student';
 begin update public.notes set contributor_name=repeat('x',121); raise exception 'Oversized credit accepted'; exception when check_violation then null; end;
 begin update public.notes set lecturer_names=array[null]; raise exception 'Null lecturer accepted'; exception when check_violation then null; end;
 begin update public.notes set lecturer_names=array['a','b','c','d','e','f']; raise exception 'Too many lecturers'; exception when check_violation then null; end;
 begin update public.notes set contributor_id='91000000-0000-4000-8000-000000000001'; raise exception 'Ownership forged'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$ begin
 assert not exists(select 1 from public.notes where title='Credit draft'),'Peer draft leaked';
 update public.notes set contributor_name='Forgery' where title='Credit draft';
 assert not found,'Peer updated credit';
end $$;
reset role;
set local role anon;
do $$ begin
 assert not exists(select 1 from public.notes where title='Credit draft'),'Anonymous draft leaked';
 assert not exists(select 1 from public.browse_published_notes() where title='Credit draft'),'Browse draft leaked';
 begin update public.notes set contributor_name='Forgery'; raise exception 'Anonymous write'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Publish fixture only as database owner; real publishing checks run in rls.sql.
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes)
 select '94000000-0000-4000-8000-000000000001',id,contributor_id,1,repeat('a',64),'ready',100 from public.notes where title='Credit draft';
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes)
 select id,note_id,1,note_id::text||'/'||id::text||'/1.webp',100,100,100 from public.note_renders where id='94000000-0000-4000-8000-000000000001';
update public.subjects set lecturer_names=array['Subject Lecturer One','Subject Lecturer Two'];
update public.notes set status='published',active_render_id='94000000-0000-4000-8000-000000000001' where title='Credit draft';
set local role anon;
do $$ begin
 assert (select lecturer_names from public.browse_published_notes() where title='Credit draft')=array['Subject Lecturer One','Subject Lecturer Two'],'Subject lecturers missing';
 assert (select contributor_name from public.browse_published_notes() where title='Credit draft')='Public Student','Public credit missing';
 assert not exists(select 1 from public.browse_published_notes() n where to_jsonb(n) ? 'contributor_id'),'Auth ID exposed in browse';
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$ begin
 update public.notes set contributor_name='Unreviewed' where title='Credit draft';
 assert not found,'Contributor edited published credit';
 update public.subjects set lecturer_names=array['Forged subject name'];
 assert not found,'Contributor edited subject lecturers';
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.notes set contributor_name='Corrected credit' where title='Credit draft';
do $$ begin assert (select contributor_name from public.notes where title='Credit draft')='Corrected credit','Admin correction failed'; end $$;
update public.subjects set lecturer_names=array['Updated catalogue lecturer'];
do $$ begin assert (select lecturer_names from public.browse_published_notes() where title='Credit draft')=array['Updated catalogue lecturer'],'Subject correction not inherited'; end $$;
rollback;
