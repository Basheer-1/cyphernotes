-- Lecturer names are owned by the admin-managed subject catalogue.
begin;
alter table public.subjects add column lecturer_names text[] not null default '{}' check(private.valid_lecturer_names(lecturer_names));
-- Preserve any already-entered names without guessing or truncating. Conflicting
-- lists over five names remain in the untouched legacy note column for review.
with names as (
 select subject_id,array_agg(distinct name order by name) as names
 from public.notes cross join lateral unnest(lecturer_names) name group by subject_id
)
update public.subjects s set lecturer_names=n.names from names n
 where s.id=n.subject_id and cardinality(n.names)<=5;
-- Existing table-level catalogue grants and admin-only RLS apply to this column.
comment on column public.subjects.lecturer_names is 'Admin-managed subject lecturers, displayed consistently on all related notes.';
comment on column public.notes.lecturer_names is 'Legacy per-note labels retained for data preservation; current UI reads subjects.lecturer_names.';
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
   s.code as subject_code,s.semester::integer,d.id as department_id,d.name as department_name,n.tags,s.lecturer_names,n.contributor_name,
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
