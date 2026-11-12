begin;
CREATE OR REPLACE FUNCTION public.browse_published_notes(p_query text, p_department uuid, p_semester integer, p_subject uuid, p_page integer, p_sort text, p_page_size integer, p_lecturer text)
 RETURNS TABLE(id uuid, title text, description text, updated_at timestamp with time zone, subject_id uuid, subject_name text, subject_code text, semester integer, department_id uuid, department_name text, total_count bigint, tags text[], lecturer_names text[], contributor_name text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
   and coalesce(p_sort,'recent') in ('recent','title','relevance','course')
 )
 select m.id,m.title,m.description,m.updated_at,m.subject_id,m.subject_name,m.subject_code,
  m.semester,m.department_id,m.department_name,count(*) over(),m.tags,m.lecturer_names,m.contributor_name from matches m
 order by case when p_sort='course' then lower(m.subject_code) end asc,
  case when p_sort='relevance' then m.relevance end desc,
  case when p_sort='title' then lower(m.title) end asc,
  case when p_sort is distinct from 'title' then m.updated_at end desc,m.id
 limit greatest(1,least(coalesce(p_page_size,12),12))
 offset (greatest(1,least(coalesce(p_page,1),9999))-1)*greatest(1,least(coalesce(p_page_size,12),12));
$function$
;
commit;