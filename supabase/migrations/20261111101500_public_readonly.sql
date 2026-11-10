-- Enable read-only discovery for guests; preserve verified-user write paths.
begin;

-- Rows and grants are both required. Anonymous readers never see drafts.
create policy notes_anon_published on public.notes for select to anon
 using (status='published' and active_render_id is not null);
create policy notes_authenticated_published on public.notes for select to authenticated
 using (status='published' and active_render_id is not null);
grant select on public.notes to anon;

drop policy departments_read on public.departments;
create policy departments_read on public.departments for select to anon,authenticated using (true);
drop policy subjects_read on public.subjects;
create policy subjects_read on public.subjects for select to anon,authenticated using (true);
grant select on public.departments,public.subjects to anon;
grant execute on function public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer),
  public.browse_published_notes(text,uuid,integer,uuid,integer,text,integer,text),
  public.reader_lecturers() to anon;
-- Existing search calls this narrowly scoped immutable helper.
grant usage on schema private to anon;
grant execute on function private.effective_note_lecturers(text[],text[]) to anon;

-- Public contributor read functions expose only intentionally displayed profile data.
create or replace function private.contributor_directory(
  p_query text default '',p_department uuid default null,p_sort text default 'notes',p_page integer default 1
) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_query is null or length(p_query)>100 or p_sort is null or p_sort not in ('notes','name')
    or p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid filters'; end if;
 return coalesce((select jsonb_agg(x) from(
  select p.id,p.name,p.avatar_version,p.notes,p.departments from private.contributor_public p
  where strpos(lower(p.name),lower(btrim(p_query)))>0
   and (p_department is null or exists(select 1 from private.contributor_counts c
        where c.contributor_id=p.user_id and c.department_id=p_department)
     or exists(select 1 from private.approved_students d
        join public.departments de on lower(de.name)=lower(d.department)
        where d.auth_user_id=p.user_id and de.id=p_department))
  order by case when p_sort='notes' then p.notes end desc,lower(p.name) collate "C",p.id
  limit 25 offset (p_page-1)*24
 )x),'[]');
end $$;
create or replace function private.contributor_leaderboards(p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page';end if;
 return coalesce((select jsonb_agg(x) from(
 select de.id,de.name,coalesce((select jsonb_agg(ranked order by ranked.rank) from(
  select p.id,p.name,p.avatar_version,c.notes,row_number() over(order by c.notes desc,lower(p.name) collate "C",p.id) as rank
  from private.contributor_counts c join private.contributor_public p on p.user_id=c.contributor_id
  where c.department_id=de.id
  order by c.notes desc,lower(p.name) collate "C",p.id limit 10)ranked),'[]') as leaders
 from public.departments de order by de.name,de.id limit 7 offset (p_page-1)*6)x),'[]');
end $$;
grant execute on function public.contributor_directory(text,uuid,text,integer),
 public.contributor_leaderboards(integer),private.contributor_directory(text,uuid,text,integer),
 private.contributor_leaderboards(integer) to anon;

-- Read-only guest access to visible discussions; archived content is always admin-only.
create or replace function private.forum_list(p_query text default '',p_category text default '',
p_page integer default 1,p_archive boolean default false)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_archive and not private.is_admin() then raise insufficient_privilege;end if;
 if p_query is null or length(p_query)>100 or p_category is null
  or p_category not in ('','questions','study','announcements')
  or p_page is null or p_page not between 1 and 10000 or p_archive is null
  then raise exception 'Invalid filters';end if;
 return coalesce((select jsonb_agg(x) from(
  select t.id,t.title,left(t.body,180) as preview,t.category,t.author_name,
   p.id as author_profile_id,
   case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end as avatar_version,
   t.pinned,t.locked,t.created_at,(t.deleted_at is not null) as hidden,
   (select count(*) from private.forum_replies r where r.thread_id=t.id and r.deleted_at is null) as replies
  from private.forum_threads t left join private.member_profiles p on p.user_id=t.author_id
  where (t.deleted_at is not null)=p_archive
   and (p_category='' or t.category=p_category)
   and (p_query='' or strpos(lower(t.title||' '||t.body),lower(btrim(p_query)))>0)
  order by t.pinned desc,t.created_at desc,t.id limit 25 offset (p_page-1)*24)x),'[]');
end $$;
create or replace function private.forum_thread(p_id uuid,p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t private.forum_threads;parent jsonb;
begin
 if p_id is null or p_page is null or p_page not between 1 and 10000 then raise exception 'Invalid page';end if;
 select * into t from private.forum_threads where id=p_id
   and (deleted_at is null or private.is_admin());
 if not found then return null;end if;
 select jsonb_build_object(
  'id',t.id,'title',t.title,'body',t.body,'category',t.category,
  'author_name',t.author_name,'author_profile_id',p.id,
  'avatar_version',case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end,
  'pinned',t.pinned,'locked',t.locked,'hidden',t.deleted_at is not null,
  'created_at',t.created_at,'own',t.author_id=auth.uid())
 into parent from private.member_profiles p where p.user_id=t.author_id;
 return jsonb_build_object('thread',parent,'replies',
  coalesce((select jsonb_agg(x) from(
   select r.id,r.body,r.author_name,p.id as author_profile_id,
    case when p.avatar_path is not null then split_part(split_part(p.avatar_path,'/',2),'.',1) end as avatar_version,
    r.created_at,r.deleted_at is not null as hidden,r.author_id=auth.uid() as own
   from private.forum_replies r left join private.member_profiles p on p.user_id=r.author_id
   where r.thread_id=t.id and (r.deleted_at is null or private.is_admin())
   order by r.created_at,r.id limit 26 offset (p_page-1)*25)x),'[]'));
end $$;
grant execute on function public.forum_list(text,text,integer,boolean),
 public.forum_thread(uuid,integer),private.forum_list(text,text,integer,boolean),
 private.forum_thread(uuid,integer) to anon;
-- Deliberately do not expose forum_status, forum_post, moderation, restriction or admin RPCs.
commit;
