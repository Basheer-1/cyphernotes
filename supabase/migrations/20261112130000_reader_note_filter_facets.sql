-- Facets reflect only actually published/rendered notes and their effective lecturers.
-- Security invoker inherits public notes read policy; no drafts are exposed.
begin;
create function public.reader_note_filter_facets()
returns table (
  department_id uuid,
  semester integer,
  subject_id uuid,
  subject_code text,
  subject_name text,
  lecturer_name text
) language sql stable security invoker set search_path='' as $fn$
  select distinct s.department_id, s.semester::integer, s.id,
   s.code, s.name, nullif(btrim(l.name),'')
  from public.notes n
  join public.subjects s on s.id=n.subject_id
  left join lateral unnest(
   private.effective_note_lecturers(n.assigned_lecturer_names,s.lecturer_names)
  ) as l(name) on true
  where n.status='published' and n.active_render_id is not null
  order by s.code,s.id,l.name
$fn$;
revoke all on function public.reader_note_filter_facets() from public;
grant execute on function public.reader_note_filter_facets() to anon,authenticated;
commit;