-- Hide empty public contributor categories. Published, ready notes are the sole source of counts.
-- No user profiles, notes, publication states or uploads are modified.
begin;

create or replace function private.contributor_directory(
  p_query text default '', p_department uuid default null,
  p_sort text default 'notes', p_page integer default 1
) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if p_query is null or length(p_query)>100
    or p_sort is null or p_sort not in ('notes','name')
    or p_page is null or p_page not between 1 and 10000
  then raise exception 'Invalid filters'; end if;

  return coalesce((
    select jsonb_agg(x) from (
      select p.id,p.name,p.avatar_version,p.notes,p.departments
      from private.contributor_public p
      where p.notes > 0
        and strpos(lower(p.name),lower(btrim(p_query))) > 0
        and (p_department is null or exists(
          select 1 from private.contributor_counts c
          where c.contributor_id=p.user_id
            and c.department_id=p_department and c.notes > 0
        ))
      order by case when p_sort='notes' then p.notes end desc,
               lower(p.name) collate "C",p.id
      limit 25 offset (p_page-1)*24
    ) x
  ), '[]'::jsonb);
end $$;

create or replace function private.contributor_leaderboards(
  p_page integer default 1
) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if p_page is null or p_page not between 1 and 10000
  then raise exception 'Invalid page'; end if;

  -- Filter empty groups BEFORE offset/limit; the seventh row is a
  -- continuation sentinel for the six cards shown in the UI.
  return coalesce((
    select jsonb_agg(x) from (
      select de.id,de.name,
        coalesce((
          select jsonb_agg(ranked order by ranked.rank)
          from (
            select p.id,p.name,p.avatar_version,c.notes,
              row_number() over (
                order by c.notes desc,lower(p.name) collate "C",p.id
              ) as rank
            from private.contributor_counts c
            join private.contributor_public p on p.user_id=c.contributor_id
            where c.department_id=de.id and c.notes > 0
            order by c.notes desc,lower(p.name) collate "C",p.id
            limit 10
          ) ranked
        ), '[]'::jsonb) as leaders
      from public.departments de
      where exists (
        select 1 from private.contributor_counts c
        join private.contributor_public p on p.user_id=c.contributor_id
        where c.department_id=de.id and c.notes > 0
      )
      order by de.name,de.id
      limit 7 offset (p_page-1)*6
    ) x
  ), '[]'::jsonb);
end $$;

-- Filter dropdown to exactly those departments which have a publicly
-- eligible contributor with >=1 published, ready note.
create or replace function private.contributor_active_departments()
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id',de.id,'name',de.name) order by de.name,de.id
  ), '[]'::jsonb)
  from public.departments de
  where exists (
    select 1 from private.contributor_counts c
    join private.contributor_public p on p.user_id=c.contributor_id
    where c.department_id=de.id and c.notes > 0
  );
$$;

revoke all on function private.contributor_active_departments() from public,anon,authenticated;
grant execute on function private.contributor_active_departments() to anon,authenticated;
create or replace function public.contributor_active_departments()
returns jsonb language sql security invoker set search_path='' as $$
  select private.contributor_active_departments();
$$;
revoke all on function public.contributor_active_departments() from public,anon,authenticated;
grant execute on function public.contributor_active_departments() to anon,authenticated;

commit;
