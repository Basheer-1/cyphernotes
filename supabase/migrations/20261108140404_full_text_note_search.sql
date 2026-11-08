begin;
-- Bounds are enforced in PostgreSQL as well as the staff form.
create function private.valid_note_tags(value text[]) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(cardinality(value)<=8 and coalesce(array_ndims(value),1)=1
   and coalesce(array_lower(value,1),1)=1
   and not exists(select 1 from unnest(value) tag
     where tag is null or char_length(tag) not between 1 and 32
       or tag<>btrim(tag) or tag ~ '[[:cntrl:],]'),false);
$$;
revoke all on function private.valid_note_tags(text[]) from public;
grant execute on function private.valid_note_tags(text[]) to authenticated,service_role;
alter table public.notes add column tags text[] not null default '{}'::text[]
 check(private.valid_note_tags(tags));
alter table public.notes add column search_vector tsvector not null default ''::tsvector;
grant insert(tags),update(tags) on public.notes to authenticated;

-- Only trigger-owned code can write the derived vector. It reads public course
-- metadata and locks the course so concurrent renames cannot leave stale tokens.
create function private.build_note_search() returns trigger
language plpgsql security definer set search_path='' as $$
declare course public.subjects%rowtype;
begin
 select * into course from public.subjects where id=new.subject_id for share;
 new.search_vector :=
   setweight(to_tsvector('english'::regconfig,new.title),'A') ||
   setweight(to_tsvector('english'::regconfig,coalesce(course.code,'')),'A') ||
   setweight(to_tsvector('english'::regconfig,array_to_string(new.tags,' ')),'B') ||
   setweight(to_tsvector('english'::regconfig,coalesce(course.name,'')),'B') ||
   setweight(to_tsvector('english'::regconfig,new.description),'C');
 -- Search-only refreshes must not change the note's editorial update time.
 if tg_op='UPDATE' and
   (to_jsonb(new)-'search_vector'-'updated_at')=(to_jsonb(old)-'search_vector'-'updated_at') then
   new.updated_at:=old.updated_at;
 end if;
 return new;
end;
$$;
revoke all on function private.build_note_search() from public,anon,authenticated;
-- Runs after notes_touch; it can preserve the editorial timestamp for derived-only updates.
create trigger notes_z_search before insert or update on public.notes
 for each row execute function private.build_note_search();
create function private.refresh_subject_search() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.notes set search_vector=search_vector where subject_id=new.id;
 return new;
end;
$$;
revoke all on function private.refresh_subject_search() from public,anon,authenticated;
create trigger subjects_refresh_search after update of name,code on public.subjects
 for each row when(old.name is distinct from new.name or old.code is distinct from new.code)
 execute function private.refresh_subject_search();
-- Backfill only the derived vector; existing text/status/ownership/timestamps stay intact.
update public.notes set search_vector=search_vector;
create index notes_published_search_idx on public.notes using gin(search_vector)
 where status='published' and active_render_id is not null;

-- Keep legacy three-argument callers working through the new default tags value.
drop function public.create_note_draft(uuid,text,text);
create function public.create_note_draft(p_subject_id uuid,p_title text,p_description text default '',p_tags text[] default '{}')
returns uuid language plpgsql security invoker set search_path='' as $$
declare note_id uuid:=gen_random_uuid();
begin
 if not private.is_staff() then raise insufficient_privilege using message='Staff membership required'; end if;
 insert into public.notes(id,subject_id,contributor_id,title,description,tags)
 values(note_id,p_subject_id,auth.uid(),p_title,p_description,p_tags);
 insert into public.note_files(note_id,object_path) values(note_id,note_id::text||'/document.pdf');
 return note_id;
end;
$$;
revoke all on function public.create_note_draft(uuid,text,text,text[]) from public,anon;
grant execute on function public.create_note_draft(uuid,text,text,text[]) to authenticated;

drop function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer);
create function public.browse_published_notes(
 p_query text default '',p_department uuid default null,p_semester integer default null,
 p_subject uuid default null,p_page integer default 1,p_sort text default 'recent',p_page_size integer default 12
) returns table(id uuid,title text,description text,updated_at timestamptz,
 subject_id uuid,subject_name text,subject_code text,semester integer,
 department_id uuid,department_name text,total_count bigint,tags text[])
language sql stable security invoker set search_path='' as $$
 with query as (select websearch_to_tsquery('english'::regconfig,left(coalesce(p_query,''),100)) as terms),
 matches as (
  select n.id,n.title,n.description,n.updated_at,s.id as subject_id,s.name as subject_name,
   s.code as subject_code,s.semester::integer,d.id as department_id,d.name as department_name,n.tags,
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
  m.semester,m.department_id,m.department_name,count(*) over(),m.tags from matches m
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
