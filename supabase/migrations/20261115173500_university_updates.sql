-- University Updates: additive, independent of contributor privileges and note media.
begin;
create table public.updates_editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now()
);
alter table public.updates_editors enable row level security;
revoke all on public.updates_editors from anon, authenticated;
grant select on public.updates_editors to authenticated;
create policy updates_editors_self on public.updates_editors for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create function private.is_updates_editor() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.updates_editors e
    join private.student_identities i on i.user_id=e.user_id
    join private.approved_students a on a.student_id=i.student_id
    where e.user_id=(select auth.uid()) and a.auth_user_id=e.user_id
      and a.active and a.account_status='active'
      and a.verification_status='verified'
  );
$$;
revoke all on function private.is_updates_editor() from public;
grant execute on function private.is_updates_editor() to authenticated;

create table public.university_updates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  title text not null check (length(btrim(title)) between 8 and 180),
  summary text not null check (length(btrim(summary)) between 15 and 500),
  body text not null check (length(btrim(body)) between 30 and 12000),
  category text not null check (category in (
    'academics','exams','admissions','fees','events','scholarships','campus','opportunities','other'
  )),
  department_id uuid references public.departments(id) on delete set null,
  source_type text not null default 'community_report'
    check (source_type in ('university_website','campus_notice','community_report')),
  source_label text not null check (length(btrim(source_label)) between 3 and 160),
  source_url text check (
    source_url is null or (length(source_url) <= 1500 and source_url ~ '^https://[^[:space:]<>"]+$')
  ),
  event_date date,
  deadline_date date,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_pinned boolean not null default false,
  author_id uuid not null references auth.users(id),
  published_by uuid references auth.users(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    to_tsvector('english'::regconfig, coalesce(title,'') || ' ' || coalesce(summary,'') || ' ' || coalesce(body,''))
  ) stored,
  constraint university_website_source check (
    source_type <> 'university_website' or
    (source_url is not null and source_url ~* '^https://([a-z0-9-]+\\.)*smiu\\.edu\\.pk(/|$|[?#])')
  ),
  constraint published_metadata_check check (
    status <> 'published' or (published_at is not null and published_by is not null)
  ),
  constraint deadline_chronology check (deadline_date is null or event_date is null or deadline_date >= event_date)
);
create index university_updates_public_idx on public.university_updates
  (status,is_pinned desc,published_at desc,id);
create index university_updates_category_idx on public.university_updates(category,status,published_at desc);
create index university_updates_department_idx on public.university_updates(department_id,status,published_at desc);
create index university_updates_fts_idx on public.university_updates using gin(search_vector);
create index university_updates_author_idx on public.university_updates(author_id,status,updated_at desc);

create function private.updates_touch_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.author_id is distinct from old.author_id
    or new.created_at is distinct from old.created_at
    or new.slug is distinct from old.slug then
    raise exception 'Update identity and URL are immutable';
  end if;
  if not private.is_admin() then
    if new.published_at is distinct from old.published_at
      or new.published_by is distinct from old.published_by
      or new.is_pinned is distinct from old.is_pinned then
      raise exception 'Only administrators can set publication metadata';
    end if;
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function private.updates_touch_guard() from public;
create trigger university_updates_touch before update on public.university_updates
for each row execute function private.updates_touch_guard();

alter table public.university_updates enable row level security;
revoke all on public.university_updates from anon, authenticated;
grant select on public.university_updates to anon, authenticated;
grant insert,update,delete on public.university_updates to authenticated;
create policy university_updates_public_read on public.university_updates
  for select to anon,authenticated using (status='published');
create policy university_updates_private_read on public.university_updates
  for select to authenticated using (
    (select private.is_admin()) or
    ((select private.is_updates_editor()) and author_id=(select auth.uid()))
  );
create policy university_updates_insert on public.university_updates
  for insert to authenticated with check (
    author_id=(select auth.uid()) and status='draft' and is_pinned=false
    and published_by is null and published_at is null
    and ((select private.is_admin()) or (select private.is_updates_editor()))
  );
create policy university_updates_edit on public.university_updates
  for update to authenticated
  using ((select private.is_admin()) or (
    (select private.is_updates_editor()) and author_id=(select auth.uid()) and status='draft'
  ))
  with check ((select private.is_admin()) or (
    (select private.is_updates_editor()) and author_id=(select auth.uid()) and status='draft'
  ));
create policy university_updates_delete on public.university_updates
  for delete to authenticated using ((select private.is_admin()) or (
    (select private.is_updates_editor()) and author_id=(select auth.uid()) and status='draft'
  ));

-- Explicit admin-only grant/revoke by verified Student ID, independent of staff_members.
create function public.admin_set_updates_editor(p_student_id text,p_enable boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator access required';
  end if;
  select a.auth_user_id into target
    from private.approved_students a
    join private.student_identities i on i.student_id=a.student_id
      and i.user_id=a.auth_user_id
    where lower(btrim(a.student_id))=lower(btrim(p_student_id))
      and a.active and a.account_status='active'
      and a.verification_status='verified';
  if target is null then
    raise exception 'No active verified student with that Student ID';
  end if;
  if p_enable then
    insert into public.updates_editors(user_id,assigned_by)
    values(target,(select auth.uid())) on conflict (user_id) do nothing;
  else
    delete from public.updates_editors where user_id=target;
  end if;
end; $$;
revoke all on function public.admin_set_updates_editor(text,boolean) from public,anon;
grant execute on function public.admin_set_updates_editor(text,boolean) to authenticated;

create function public.admin_updates_editor_list()
returns table(user_id uuid,student_id text,student_name text,assigned_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator access required';
  end if;
  return query
  select e.user_id,a.student_id,a.student_name,e.assigned_at
  from public.updates_editors e
  left join private.approved_students a on a.auth_user_id=e.user_id
  order by e.assigned_at desc limit 250;
end; $$;
revoke all on function public.admin_updates_editor_list() from public,anon;
grant execute on function public.admin_updates_editor_list() to authenticated;
commit;
