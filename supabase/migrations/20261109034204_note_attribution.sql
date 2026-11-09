-- Public credit labels only. Never derive names from private Auth email/metadata.
begin;
create function private.valid_lecturer_names(names text[]) returns boolean
language sql immutable set search_path='' as $$
 select coalesce(array_ndims(names),1)=1 and cardinality(names)<=5 and not exists(
 select 1 from unnest(names) n where n is null or char_length(btrim(n)) not between 1 and 120 or n ~ '[[:cntrl:]]');
$$;
revoke all on function private.valid_lecturer_names(text[]) from public;
grant execute on function private.valid_lecturer_names(text[]) to anon,authenticated,service_role;
alter table public.notes
 add column lecturer_names text[] not null default '{}' check(private.valid_lecturer_names(lecturer_names)),
 add column contributor_name text not null default '' check(char_length(contributor_name)<=120 and contributor_name !~ '[[:cntrl:]]');
grant select(lecturer_names,contributor_name) on public.notes to anon,authenticated;
grant insert(lecturer_names,contributor_name),update(lecturer_names,contributor_name) on public.notes to authenticated;
comment on column public.notes.contributor_name is 'Public editorial attribution; not an identity or authorization claim. Ownership stays contributor_id.';
comment on column public.notes.lecturer_names is 'Per-note lecturer labels: the same subject can have different lecturers. No claim of endorsement.';
-- Defaults preserve older callers while creating all metadata and file references atomically.
drop function public.create_note_draft(uuid,text,text,text[]);
create function public.create_note_draft(p_subject_id uuid,p_title text,p_description text default '',p_tags text[] default '{}',p_lecturer_names text[] default '{}',p_contributor_name text default '')
returns uuid language plpgsql security invoker set search_path='' as $$
declare note_id uuid:=gen_random_uuid();
begin
 if not private.is_staff() then raise insufficient_privilege using message='Staff membership required'; end if;
 insert into public.notes(id,subject_id,contributor_id,title,description,tags,lecturer_names,contributor_name)
 values(note_id,p_subject_id,auth.uid(),p_title,p_description,p_tags,p_lecturer_names,p_contributor_name);
 insert into public.note_files(note_id,object_path) values(note_id,note_id::text||'/document.pdf');
 return note_id;
end;
$$;
revoke all on function public.create_note_draft(uuid,text,text,text[],text[],text) from public,anon;
grant execute on function public.create_note_draft(uuid,text,text,text[],text[],text) to authenticated;
drop function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer);
create function public.browse_published_notes(
 p_query text default '',p_department uuid default null,p_semester integer default null,
 p_subject uuid default null,p_page integer default 1,p_sort text default 'recent',p_page_size integer default 12
) returns table(id uuid,title text,description text,updated_at timestamptz,
 subject_id uuid,subject_name text,subject_code text,semester integer,
 department_id uuid,department_name text,total_count bigint,tags text[],lecturer_names text[],contributor_name text)
language sql stable security invoker set search_path='' as $$
 with query as (select websearch_to_tsquery('english'::regconfig,left(coalesce(p_query,''),100)) as terms),
 matches as (
  select n.id,n.title,n.description,n.updated_at,s.id as subject_id,s.name as subject_name,
   s.code as subject_code,s.semester::integer,d.id as department_id,d.name as department_name,n.tags,n.lecturer_names,n.contributor_name,
   case when btrim(coalesce(p_query,''))='' then 0 else ts_rank_cd(n.search_vector,query.terms) end as relevance
  from public.notes n join public.subjects s on s.id=n.subject_id
  join public.departments d on d.id=s.department_id cross join query
  where n.status='published' and n.active_render_id is not null
   and (p_department is null or s.department_id=p_department)
   and (p_subject is null or s.id=p_subject) and (p_semester is null or s.semester=p_semester)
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
revoke all on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) from public;
grant execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) to anon,authenticated;
comment on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer)
 is 'RLS-enforced published metadata search, weighted English FTS, fixed page cap; no private media data.';
commit;
