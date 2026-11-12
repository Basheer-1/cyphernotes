-- Disposable database only. All fixtures roll back; no hosted writes.
begin;
insert into auth.users(id) values
 ('61000000-0000-4000-8000-000000000001'),('61000000-0000-4000-8000-000000000002'),('61000000-0000-4000-8000-000000000003');
insert into public.staff_members(user_id,role) values
 ('61000000-0000-4000-8000-000000000001','admin'),('61000000-0000-4000-8000-000000000002','contributor'),('61000000-0000-4000-8000-000000000003','contributor');
insert into public.departments(id,name,slug) values('71000000-0000-4000-8000-000000000001','Search fixtures','search-fixtures');
insert into public.subjects(id,department_id,name,code,semester) values
 ('72000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000001','Programming Foundations','CS101',1),
 ('72000000-0000-4000-8000-000000000002','71000000-0000-4000-8000-000000000001','Database Systems','DB201',2);
insert into public.notes(id,subject_id,contributor_id,title,description,tags) values
 ('73000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000002','Loop patterns','Repeating instructions',array['iteration','revision']),
 ('73000000-0000-4000-8000-000000000002','72000000-0000-4000-8000-000000000002','61000000-0000-4000-8000-000000000002','Practice exercises','Loops and pattern examples',array['homework']),
 ('73000000-0000-4000-8000-000000000003','72000000-0000-4000-8000-000000000001','61000000-0000-4000-8000-000000000002','Secret loops','Private summary',array['hiddenkeyword']);
insert into public.note_renders(id,note_id,created_by,page_count,original_sha256,state,total_bytes)
 select md5('search-render-'||g)::uuid,('73000000-0000-4000-8000-'||lpad(g::text,12,'0'))::uuid,
 '61000000-0000-4000-8000-000000000002',1,repeat('e',64),'ready',100 from generate_series(1,2) g;
insert into public.note_pages(render_id,note_id,page_number,object_path,width,height,size_bytes)
 select id,note_id,1,note_id::text||'/'||id::text||'/1.webp',100,100,100 from public.note_renders;
update public.notes n set status='published',active_render_id=r.id from public.note_renders r where r.note_id=n.id;
set local role anon;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_query=>'loops'))=2,'Stemming failed or draft leaked';
 assert (select count(*) from public.reader_note_filter_facets())=2,'Published-only facets should exclude drafts';
 assert (select string_agg(subject_code,',' order by subject_code) from public.reader_note_filter_facets())='CS101,DB201','Facet order/code incorrect';
 assert (select subject_code from public.browse_published_notes(p_sort=>'course',p_page_size=>1))='CS101','Course-code sort incorrect';
 assert (select title from public.browse_published_notes(p_query=>'loops',p_sort=>'relevance',p_page_size=>1))='Loop patterns','Title ranking failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'"loop patterns"'))=1,'Quoted phrase failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'iteration'))=1,'Tag not indexed';
 assert (select count(*) from public.browse_published_notes(p_query=>'repeating'))=1,'Summary not indexed';
 assert (select count(*) from public.browse_published_notes(p_query=>'programming loop'))=1,'Subject/title cross-field match failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'CS101'))=1,'Course code failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'iteration OR homework'))=2,'OR search failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'loops -homework'))=1,'Exclusion failed';
 assert (select count(*) from public.browse_published_notes(p_query=>'the and'))=0,'Stopwords broadened results';
 assert (select count(*) from public.browse_published_notes(p_query=>'%%%'))=0,'Punctuation broadened results';
 assert (select count(*) from public.browse_published_notes(p_query=>'hiddenkeyword'))=0,'Draft tag leaked';
 assert (select count(*) from public.browse_published_notes(p_query=>'loops',p_semester=>2))=1,'Filter ignored';
 assert (select min(total_count) from public.browse_published_notes(p_query=>'loops',p_page=>2,p_page_size=>1))=2,'FTS page/count failed';
 assert not exists(select 1 from public.browse_published_notes(p_query=>'loops') n where to_jsonb(n) ?| array['search_vector','contributor_id','object_path','active_render_id']),'Private fields in search';
 begin update public.notes set tags=array['attack'];raise exception 'Anonymous tags write';exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_query=>'hiddenkeyword'))=0,'Admin public-search draft leak';
 begin update public.notes set search_vector=to_tsvector('forged');raise exception 'Admin can forge index';exception when insufficient_privilege then null;end;
 begin perform private.refresh_subject_search();raise exception 'Refresh helper exposed';exception when insufficient_privilege then null;end;
end $$;
-- Admin course renames refresh all related vectors without changing editorial timestamps.
reset role;
create temporary table old_times as select id,updated_at from public.notes;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.subjects set name='Computational Thinking',code='CT101' where id='72000000-0000-4000-8000-000000000001';
reset role;
do $$ begin
 assert not exists(select 1 from public.notes n join old_times t using(id) where n.updated_at<>t.updated_at),'Index refresh changed editorial times';
end $$;
set local role anon;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_query=>'computational'))=1,'Subject rename stale';
 assert (select count(*) from public.browse_published_notes(p_query=>'programming'))=0,'Old subject tokens remain';
 assert (select count(*) from public.browse_published_notes(p_query=>'CT101'))=1,'Code rename stale';
end $$;
reset role;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000002',true);
set local role authenticated;
do $$ declare draft_id uuid; begin
 draft_id:=public.create_note_draft('72000000-0000-4000-8000-000000000001','Atomic tag fixture','Summary',array['tagged']);
 assert exists(select 1 from public.notes where id=draft_id and tags=array['tagged']),'Atomic tags missing';
 assert exists(select 1 from public.note_files where note_id=draft_id),'Atomic file reservation missing';
 update public.notes set tags=array['updatedtag'],description='Changed summary',subject_id='72000000-0000-4000-8000-000000000002' where id=draft_id;
 assert exists(select 1 from public.notes where id=draft_id and search_vector @@ plainto_tsquery('english','updatedtag database changed')),'Draft index update failed';
 begin update public.notes set tags=array[repeat('x',33)] where id=draft_id;raise exception 'Oversized tag accepted';exception when check_violation then null;end;
 begin update public.notes set tags=array_fill('x'::text,array[9]) where id=draft_id;raise exception 'Too many tags accepted';exception when check_violation then null;end;
 begin update public.notes set tags=array[null::text] where id=draft_id;raise exception 'Null tag accepted';exception when check_violation then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','61000000-0000-4000-8000-000000000003',true);
set local role authenticated;
do $$ begin
 update public.notes set tags=array['attack'] where id='73000000-0000-4000-8000-000000000003';
 assert not found,'Peer tag edit allowed';
end $$;
reset role;
-- Unpublication removes both direct results and matching counts immediately.
update public.notes set status='draft',active_render_id=null where id='73000000-0000-4000-8000-000000000001';
set local role anon;
do $$ begin
 assert (select count(*) from public.browse_published_notes(p_query=>'iteration'))=0,'Unpublished tag result remains';
 assert (select min(total_count) from public.browse_published_notes(p_query=>'loops'))=1,'Unpublished note counted';
end $$;
reset role;
rollback;
