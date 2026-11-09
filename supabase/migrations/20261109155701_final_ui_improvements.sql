-- Additive compatibility: existing editorial credits, identities, roles and files remain intact.
begin;
alter table public.notes add column assigned_lecturer_names text[] not null default '{}' check(private.valid_lecturer_names(assigned_lecturer_names));
grant select(assigned_lecturer_names),insert(assigned_lecturer_names),update(assigned_lecturer_names) on public.notes to authenticated;
comment on column public.notes.assigned_lecturer_names is 'Optional per-note lecturer assignment; empty inherits subject catalogue. Legacy lecturer_names preserved.';
create function private.effective_note_lecturers(assigned text[],catalogue text[]) returns text[] language sql immutable set search_path='' as $$
 select case when cardinality(assigned)>0 then assigned else coalesce(catalogue,'{}'::text[]) end;
$$;
revoke all on function private.effective_note_lecturers(text[],text[]) from public,anon;
grant execute on function private.effective_note_lecturers(text[],text[]) to authenticated,service_role;
create or replace function public.create_note_draft(p_subject_id uuid,p_title text,p_description text default '',p_tags text[] default '{}',p_lecturer_names text[] default '{}',p_contributor_name text default '')
returns uuid language plpgsql security invoker set search_path='' as $$
declare note_id uuid:=gen_random_uuid();
begin
 if not private.is_staff() then raise insufficient_privilege using message='Staff membership required'; end if;
 insert into public.notes(id,subject_id,contributor_id,title,description,tags,lecturer_names,assigned_lecturer_names,contributor_name)
 values(note_id,p_subject_id,auth.uid(),p_title,p_description,p_tags,p_lecturer_names,p_lecturer_names,p_contributor_name);
 insert into public.note_files(note_id,object_path) values(note_id,note_id::text||'/document.pdf');
 return note_id;
end;
$$;
create or replace function private.build_note_search() returns trigger
language plpgsql security definer set search_path='' as $$
declare course public.subjects%rowtype;
begin
 select * into course from public.subjects where id=new.subject_id for share;
 new.search_vector :=
   setweight(to_tsvector('english'::regconfig,new.title),'A') ||
   setweight(to_tsvector('english'::regconfig,coalesce(course.code,'')),'A') ||
   setweight(to_tsvector('english'::regconfig,array_to_string(new.tags,' ')),'B') ||
   setweight(to_tsvector('english'::regconfig,coalesce(course.name,'')),'B') ||
   setweight(to_tsvector('english'::regconfig,array_to_string(private.effective_note_lecturers(new.assigned_lecturer_names,course.lecturer_names),' ')),'B') ||
   setweight(to_tsvector('english'::regconfig,new.description),'C');
 -- Search-only refreshes must not change the note's editorial update time.
 if tg_op='UPDATE' and
   (to_jsonb(new)-'search_vector'-'updated_at')=(to_jsonb(old)-'search_vector'-'updated_at') then
   new.updated_at:=old.updated_at;
 end if;
 return new;
end;
$$;
-- Catalogue lecturer edits refresh inherited search tokens without changing publication/ownership.
drop trigger subjects_refresh_search on public.subjects;
create trigger subjects_refresh_search after update of name,code,lecturer_names on public.subjects
 for each row when(old.name is distinct from new.name or old.code is distinct from new.code or old.lecturer_names is distinct from new.lecturer_names)
 execute function private.refresh_subject_search();
update public.notes set search_vector=search_vector;
create function public.browse_published_notes(
 p_query text,p_department uuid,p_semester integer,
 p_subject uuid,p_page integer,p_sort text,p_page_size integer,p_lecturer text
) returns table(id uuid,title text,description text,updated_at timestamptz,
 subject_id uuid,subject_name text,subject_code text,semester integer,
 department_id uuid,department_name text,total_count bigint,tags text[],lecturer_names text[],contributor_name text)
language sql stable security invoker set search_path='' as $$
 with query as (select websearch_to_tsquery('english'::regconfig,left(coalesce(p_query,''),100)) as terms),
 matches as (
  select n.id,n.title,n.description,n.updated_at,s.id as subject_id,s.name as subject_name,
   s.code as subject_code,s.semester::integer,d.id as department_id,d.name as department_name,n.tags,private.effective_note_lecturers(n.assigned_lecturer_names,s.lecturer_names) as lecturer_names,n.contributor_name,
   case when btrim(coalesce(p_query,''))='' then 0 else ts_rank_cd(n.search_vector,query.terms) end as relevance
  from public.notes n join public.subjects s on s.id=n.subject_id
  join public.departments d on d.id=s.department_id cross join query
  where n.status='published' and n.active_render_id is not null
   and (p_department is null or s.department_id=p_department)
   and (p_subject is null or s.id=p_subject) and (p_semester is null or s.semester=p_semester)
   and (nullif(btrim(p_lecturer),'') is null or exists(select 1 from unnest(private.effective_note_lecturers(n.assigned_lecturer_names,s.lecturer_names)) lecturer where lower(btrim(lecturer))=lower(btrim(p_lecturer))))
   and char_length(coalesce(p_lecturer,''))<=120 and coalesce(p_lecturer,'') !~ '[[:cntrl:]]'
   and char_length(coalesce(p_query,''))<=100
   and (btrim(coalesce(p_query,''))='' or n.search_vector @@ query.terms)
   and coalesce(p_page,1) between 1 and 9999
   and coalesce(p_sort,'recent') in ('recent','title','relevance')
 )
 select m.id,m.title,m.description,m.updated_at,m.subject_id,m.subject_name,m.subject_code,
  m.semester,m.department_id,m.department_name,count(*) over(),m.tags,m.lecturer_names,m.contributor_name from matches m
 order by case when p_sort='relevance' then m.relevance end desc,
  case when p_sort='title' then lower(m.title) end asc,
  case when p_sort is distinct from 'title' then m.updated_at end desc,m.id
 limit greatest(1,least(coalesce(p_page_size,12),12))
 offset (greatest(1,least(coalesce(p_page,1),9999))-1)*greatest(1,least(coalesce(p_page_size,12),12));
$$;
revoke all on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer,text) from public,anon;
grant execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer,text) to authenticated;
-- Keep the exact old signature usable during rolling frontend deployments.
create or replace function public.browse_published_notes(
 p_query text default '',p_department uuid default null,p_semester integer default null,
 p_subject uuid default null,p_page integer default 1,p_sort text default 'recent',p_page_size integer default 12
) returns table(id uuid,title text,description text,updated_at timestamptz,
 subject_id uuid,subject_name text,subject_code text,semester integer,
 department_id uuid,department_name text,total_count bigint,tags text[],lecturer_names text[],contributor_name text)
language sql stable security invoker set search_path='' as $$
 select * from public.browse_published_notes(p_query,p_department,p_semester,p_subject,p_page,p_sort,p_page_size,null::text);
$$;
revoke all on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) from public,anon;
grant execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) to authenticated;
create function public.reader_lecturers() returns setof text language sql stable security invoker set search_path='' as $$
 select distinct on(lower(btrim(name))) btrim(name) from (
 select unnest(s.lecturer_names) as name from public.subjects s
 union all select unnest(n.assigned_lecturer_names) from public.notes n where n.status='published' and n.active_render_id is not null
 ) names where char_length(btrim(name)) between 1 and 120 order by lower(btrim(name)),btrim(name) limit 1000;
$$;
revoke all on function public.reader_lecturers() from public,anon;
grant execute on function public.reader_lecturers() to authenticated;
-- No caller-supplied ID/email: current live student grant and approved binding only.
create function public.current_student_profile() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('student_name',d.student_name,'student_id',d.student_id,'verified_email',d.verified_email,'account_status',d.account_status)
 from private.approved_students d join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 where i.user_id=(select auth.uid()) and (select private.is_student());
$$;
revoke all on function public.current_student_profile() from public,anon;
grant execute on function public.current_student_profile() to authenticated;
commit;
