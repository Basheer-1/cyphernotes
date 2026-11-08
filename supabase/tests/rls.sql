-- Run against a disposable migrated Supabase database: psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/rls.sql
-- All fixtures are rolled back. Never target production.
begin;
insert into auth.users(id) values
('10000000-0000-0000-0000-000000000001'),
('10000000-0000-0000-0000-000000000002'),
('10000000-0000-0000-0000-000000000003');
insert into public.staff_members(user_id, role) values
('10000000-0000-0000-0000-000000000001','admin'),
('10000000-0000-0000-0000-000000000002','contributor');
insert into public.departments(id,name,slug) values ('20000000-0000-0000-0000-000000000001','Test','test');
insert into public.subjects(id,department_id,semester,name,code) values
('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'Test','T1');
insert into public.notes(id,subject_id,contributor_id,title,status) values
('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Draft','draft'),
('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Public','draft');
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes) values
('50000000-0000-4000-8000-000000000001','40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002',1,repeat('a',64),'ready',100);
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes) values
('50000000-0000-4000-8000-000000000001','40000000-0000-0000-0000-000000000002',1,'40000000-0000-0000-0000-000000000002/50000000-0000-4000-8000-000000000001/1.webp',100,100,100);
update public.notes set status='published',active_render_id='50000000-0000-4000-8000-000000000001' where id='40000000-0000-0000-0000-000000000002';
insert into public.note_files values
('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001/document.pdf');
insert into storage.objects(bucket_id,name) values ('notes','40000000-0000-0000-0000-000000000001/document.pdf');
-- Public search must exclude drafts even when its caller is an administrator.
set local role anon;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_department=>'20000000-0000-0000-0000-000000000001'))=1,'Search draft leak';
 assert (select title from public.browse_published_notes(p_query=>'pUbLiC'))='Public','Case-insensitive title search failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'%'))=0,'Search wildcard broadening';
 assert (select count(*) from public.browse_published_notes(p_query=>'''''' || ' OR true --'))=0,'Search injection';
 assert (select count(*) from public.browse_published_notes(p_semester=>2))=0,'Semester filter ignored';
 assert (select count(*) from public.browse_published_notes(p_subject=>'30000000-0000-0000-0000-000000000001',p_page=>2))=0,'Pagination ignored';
 assert (select count(*) from public.browse_published_notes(p_page=>0))=0,'Invalid page accepted';
 assert (select total_count from public.browse_published_notes(p_query=>'T1',p_page_size=>1))=1,'Course search/count failed';
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_department=>'20000000-0000-0000-0000-000000000001'))=1,'Admin public search draft leak';
end $$;
reset role;
set local role anon;
do $$ begin
  assert (select count(*) from public.notes where id in ('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002')) = 1, 'Anonymous draft leak';
  assert (select count(*) from storage.objects where bucket_id='notes') = 0, 'Anonymous PDF leak';
  begin
    insert into public.notes(subject_id,contributor_id,title) values
    ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','Attack');
    raise exception 'Anonymous write allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
do $$ begin
  assert (select count(*) from public.notes where id in ('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002')) = 1, 'Nonstaff draft leak';
  assert (select count(*) from storage.objects where bucket_id='notes') = 0, 'Nonstaff PDF leak';
  begin
    insert into public.staff_members(user_id,role) values ((select auth.uid()),'admin');
    raise exception 'Self promotion allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- A different staff member must not see or mutate this contributor's draft.
insert into public.staff_members(user_id,role) values ('10000000-0000-0000-0000-000000000003','contributor');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
do $$ begin
  assert (select count(*) from public.notes where id in ('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002')) = 1, 'Peer draft leak';
  assert (select count(*) from storage.objects where bucket_id='notes') = 0, 'Peer PDF leak';
  update public.notes set title='Attack' where status='draft';
  assert not found, 'Peer draft edit allowed';
  delete from public.notes where status='draft';
  assert not found, 'Peer draft delete allowed';
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ begin
  assert (select count(*) from public.notes where id in ('40000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000002')) = 2, 'Owner cannot read draft';
  assert (select count(*) from storage.objects where bucket_id='notes') = 1, 'Owner cannot read PDF';
  update public.notes set title='Edited' where status='draft';
  assert found, 'Owner cannot edit draft';
  update public.notes set title='Unauthorized' where status='published';
  assert not found, 'Contributor can edit published note';
  begin
    update public.notes set status='published' where status='draft';
    raise exception 'Contributor can publish';
  exception when insufficient_privilege then null; end;
  begin
    update public.notes set contributor_id='10000000-0000-0000-0000-000000000003' where status='draft';
    raise exception 'Ownership transfer allowed';
  exception when insufficient_privilege then null;
  when raise_exception then
    if sqlerrm <> 'Note identity and ownership are immutable' then raise; end if;
  end;
  begin
    insert into storage.objects(bucket_id,name) values ('notes','unlinked/document.pdf');
    raise exception 'Unlinked upload allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$ begin
  begin
    update public.notes set status='published' where status='draft';
    raise exception 'Admin can bypass verified publishing';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select not public and file_size_limit=20971520 and allowed_mime_types=array['application/pdf'] from storage.buckets where id='notes'), 'Bucket constraints missing';
end $$;
-- Transactional draft creation must use the caller's identity and create its file row.
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$
declare created uuid;
begin
  created := public.create_note_draft('30000000-0000-0000-0000-000000000001','RPC draft','Description');
  assert exists(select 1 from public.notes where id=created and contributor_id=auth.uid() and status='draft'), 'RPC owner/status incorrect';
  assert exists(select 1 from public.note_files where note_id=created and object_path=created::text || '/document.pdf'), 'RPC file reference missing';
  begin
    insert into public.departments(name,slug) values ('Unauthorized','unauthorized');
    raise exception 'Contributor can create catalogue items';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000099',true);
set local role authenticated;
do $$ begin
  begin
    perform public.create_note_draft('30000000-0000-0000-0000-000000000001','Nonstaff','');
    raise exception 'Nonstaff RPC access allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform public.create_note_draft('30000000-0000-0000-0000-000000000001','Anonymous','');
    raise exception 'Anonymous RPC access allowed';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Page objects have no anonymous OR staff SELECT policy: only the guarded 60s signer reads them.
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
set local role authenticated;
do $$ declare rendered uuid; begin
 rendered:=public.begin_note_render('40000000-0000-0000-0000-000000000001',2,repeat('b',64));
 insert into storage.objects(bucket_id,name) select 'note-pages',object_path from public.note_pages where render_id=rendered;
 assert (select count(*) from storage.objects where bucket_id='note-pages')=0,'Staff can bypass short-lived signer';
 assert not private.original_is_mutable('40000000-0000-0000-0000-000000000001'),'Original mutable during conversion';
 begin
  delete from storage.objects where bucket_id='notes' and name='40000000-0000-0000-0000-000000000001/document.pdf';
  assert not found,'Original delete allowed';
 exception when insufficient_privilege then null; end;
 begin update public.note_renders set state='ready' where id=rendered; raise exception 'Contributor can self-verify'; exception when insufficient_privilege then null; end;
 begin perform public.publish_verified_note('40000000-0000-0000-0000-000000000001',(select id from public.note_renders where note_id='40000000-0000-0000-0000-000000000001')); raise exception 'Contributor can call publisher'; exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
set local role authenticated;
do $$ begin
 assert (select count(*) from public.note_renders)=0,'Peer render leak';
 assert (select count(*) from public.note_pages)=0,'Peer page manifest leak';
end $$;
reset role;
set local role service_role;
do $$ begin
 update public.note_renders set state='ready',total_bytes=200 where note_id='40000000-0000-0000-0000-000000000001';
 begin perform public.publish_verified_note('40000000-0000-0000-0000-000000000001',(select id from public.note_renders where note_id='40000000-0000-0000-0000-000000000001')); raise exception 'Incomplete render published'; exception when check_violation then null; end;
 update public.note_pages set width=100,height=100,size_bytes=100 where note_id='40000000-0000-0000-0000-000000000001';
 begin perform public.publish_verified_note('40000000-0000-0000-0000-000000000001','ffffffff-ffff-4fff-8fff-ffffffffffff'); raise exception 'Stale review published a replacement'; exception when check_violation then null; end;
 perform public.publish_verified_note('40000000-0000-0000-0000-000000000001',(select id from public.note_renders where note_id='40000000-0000-0000-0000-000000000001'));
 assert exists(select 1 from public.notes where id='40000000-0000-0000-0000-000000000001' and status='published'),'Verified publish failed';
 begin perform public.claim_media_change('40000000-0000-0000-0000-000000000001','reset'); raise exception 'Published pages can be reset'; exception when check_violation then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 assert (select count(*) from storage.objects where bucket_id in ('notes','note-pages'))=0,'Anonymous media leak';
 begin perform public.publish_verified_note('40000000-0000-0000-0000-000000000001',(select id from public.note_renders where note_id='40000000-0000-0000-0000-000000000001')); raise exception 'Anonymous publisher'; exception when insufficient_privilege then null; end;
 begin perform 1 from public.note_pages; raise exception 'Anonymous manifest table access'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
update public.notes set status='draft',active_render_id=null where id='40000000-0000-0000-0000-000000000001';
select public.claim_media_change('40000000-0000-0000-0000-000000000001','reset');
do $$ begin
 begin perform public.publish_verified_note('40000000-0000-0000-0000-000000000001',(select id from public.note_renders where note_id='40000000-0000-0000-0000-000000000001')); raise exception 'Reset raced with publication'; exception when check_violation then null; end;
end $$;
reset role;
-- Real multi-page result set: count, stable ordering, bounds and safe projection.
insert into public.notes(id,subject_id,contributor_id,title,description)
select md5('browse-note-'||g)::uuid,'30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002',
 'Pagination '||lpad(g::text,2,'0'),'browse-pagination-fixture' from generate_series(1,14) g;
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes)
select md5('browse-render-'||g)::uuid,md5('browse-note-'||g)::uuid,'10000000-0000-0000-0000-000000000002',1,repeat('d',64),'ready',100 from generate_series(1,14) g;
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes)
select md5('browse-render-'||g)::uuid,md5('browse-note-'||g)::uuid,1,md5('browse-note-'||g)::uuid||'/'||md5('browse-render-'||g)::uuid||'/1.webp',100,100,100 from generate_series(1,14) g;
update public.notes n set status='published',active_render_id=r.id from public.note_renders r where n.id=r.note_id and n.description='browse-pagination-fixture';
set local role anon;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_query=>'browse-pagination-fixture',p_page_size=>999))=12,'Page cap ignored';
 assert (select min(total_count) from public.browse_published_notes(p_query=>'browse-pagination-fixture'))=14,'Count is page size';
 assert (select count(*) from public.browse_published_notes(p_query=>'browse-pagination-fixture',p_page=>2))=2,'Second page incorrect';
 assert (select title from public.browse_published_notes(p_query=>'browse-pagination-fixture',p_sort=>'title',p_page_size=>1))='Pagination 01','Title order incorrect';
 assert not exists(select 1 from public.browse_published_notes(p_query=>'browse-pagination-fixture') n where to_jsonb(n)::text like '%document.pdf%'),'Original path exposed';
end $$;
reset role;
rollback;
