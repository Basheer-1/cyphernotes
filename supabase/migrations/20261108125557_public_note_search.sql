-- Metadata only; invoker privileges retain RLS for every join. No media paths.
create function public.browse_published_notes(
  p_query text default '', p_department uuid default null,
  p_semester integer default null, p_subject uuid default null,
  p_page integer default 1, p_sort text default 'recent', p_page_size integer default 12
) returns table (
  id uuid, title text, description text, updated_at timestamptz,
  subject_id uuid, subject_name text, subject_code text, semester integer,
  department_id uuid, department_name text, total_count bigint
) language sql stable security invoker set search_path = '' as $$
  select n.id, n.title, n.description, n.updated_at,
    s.id, s.name, s.code, s.semester, d.id, d.name, count(*) over ()
  from public.notes n
  join public.subjects s on s.id = n.subject_id
  join public.departments d on d.id = s.department_id
  where n.status = 'published' and n.active_render_id is not null
    and (p_department is null or s.department_id = p_department)
    and (p_semester is null or s.semester = p_semester)
    and (p_subject is null or s.id = p_subject)
    -- Literal substring, not SQL wildcards or PostgREST filter syntax.
    and length(coalesce(p_query,'')) <= 100
    and (coalesce(p_query,'') = '' or strpos(lower(concat_ws(' ',n.title,n.description,s.name,s.code)),lower(btrim(p_query))) > 0)
    and coalesce(p_page,1) between 1 and 9999
    and coalesce(p_sort,'recent') in ('recent','title')
  order by case when p_sort = 'title' then lower(n.title) end asc,
    case when p_sort is distinct from 'title' then n.updated_at end desc, n.id
  limit greatest(1,least(coalesce(p_page_size,12),12))
  offset (greatest(1,least(coalesce(p_page,1),9999)) - 1) * greatest(1,least(coalesce(p_page_size,12),12));
$$;
revoke all on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) from public;
grant execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) to anon, authenticated;
comment on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer) is 'Published-note metadata search; anonymous-safe, bounded, RLS-enforced. Never returns storage paths.';
