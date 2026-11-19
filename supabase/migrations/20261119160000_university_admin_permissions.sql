begin;

-- Distinct restricted institutional role. The existing full administrator
-- predicate deliberately remains unchanged for student identity, payments,
-- access recovery, and role management.
alter table public.staff_members drop constraint staff_members_role_check;
alter table public.staff_members add constraint staff_members_role_check
  check (role in ('admin','contributor','university_admin'));

create or replace function private.is_content_admin()
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(
  select 1 from public.staff_members m
  join auth.sessions s on s.user_id=m.user_id
  where m.user_id=auth.uid() and m.role in ('admin','university_admin')
    and (m.role='admin' or (m.source='legacy' and exists(
      select 1 from private.admin_login_ids a
      where a.user_id=m.user_id
    )))
    and (m.source='legacy' or private.is_student())
    and s.id::text=auth.jwt()->>'session_id'
    and (s.not_after is null or s.not_after>now())
 );
$fn$;
revoke all on function private.is_content_admin() from public,anon,authenticated;
-- Authenticated RLS queries need EXECUTE; the private schema is not exposed by PostgREST.
grant execute on function private.is_content_admin() to authenticated;

-- Existing Council login/provisioning must use the restricted role, never
-- the privileged admin role. This prevents freshly-created Council IDs from
-- silently becoming full administrators.
do $role_functions$
declare fn text;
begin
  select pg_get_functiondef('public.resolve_council_admin_login(text,text)'::regprocedure) into fn;
  if position($lit$m.role='admin'$lit$ in fn)=0 then raise exception 'Council login guard changed';end if;
  execute replace(fn,$lit$m.role='admin'$lit$,$lit$m.role='university_admin'$lit$);

  select pg_get_functiondef('public.provision_council_admin(text,uuid)'::regprocedure) into fn;
  if position($lit$values(p_user_id,'admin','legacy')$lit$ in fn)=0 then
    raise exception 'Council account provisioning guard changed';end if;
  execute replace(fn,$lit$values(p_user_id,'admin','legacy')$lit$,
    $lit$values(p_user_id,'university_admin','legacy')$lit$);

  select pg_get_functiondef('private.account_profile()'::regprocedure) into fn;
  if position($lit$case when m.role='admin' then 'Administrator' else 'Contributor' end$lit$ in fn)=0
     then raise exception 'Profile role label changed';end if;
  execute replace(fn,
    $lit$case when m.role='admin' then 'Administrator' else 'Contributor' end$lit$,
    $lit$case when m.role='admin' then 'Administrator' when m.role='university_admin' then 'University Administrator' else 'Contributor' end$lit$);
end $role_functions$;

-- Only these explicit editorial/moderation functions get extended access.
-- All other is_admin() references remain full-admin-only. Validate each
-- function exists and contains the expected guard before replacing it.
do $migration$
declare f record; original text;
begin
  for f in select nsp,proname,arg_types from (values
    ('private','can_manage_note','uuid'),
    ('private','can_read_note_file','uuid'),
    ('private','enforce_contributor_note_subject',''),
    ('private','updates_touch_guard',''),
    ('private','contributor_admin_list','integer,text'),
    ('private','contributor_admin_history','uuid'),
    ('private','review_contributor','uuid,text,text,text'),
    ('private','revoke_contributor','uuid,text'),
    ('private','forum_admin_queue',''),
    ('private','forum_moderate','text,uuid,text,integer'),
    ('public','contributor_upload_scope','')
  ) as allowed(nsp,proname,arg_types)
  loop
    select pg_get_functiondef(to_regprocedure(format('%I.%I(%s)',f.nsp,f.proname,f.arg_types)))
       into original;
    if original is null or position('private.is_admin()' in original)=0 then
      raise exception 'Missing expected permissions guard in %.%(%)',f.nsp,f.proname,f.arg_types;
    end if;
    if f.nsp='private' and f.proname='forum_moderate' then
      if position($lit$role='admin'$lit$ in original)=0 then
        raise exception 'Forum privileged-account protection changed'; end if;
      original:=replace(original,$lit$role='admin'$lit$,
        $lit$role in ('admin','university_admin')$lit$);
    end if;
    execute replace(original,'private.is_admin()','private.is_content_admin()');
  end loop;
end $migration$;

-- Catalogue: allow editorial insert and update, including linked courses.
-- Permanent catalogue deletions remain reserved to full admins.
drop policy if exists council_department_insert on public.departments;
create policy council_department_insert on public.departments for insert
 to authenticated with check ((select private.is_content_admin()));
drop policy if exists council_department_update on public.departments;
create policy council_department_update on public.departments for update
 to authenticated using ((select private.is_content_admin()))
 with check ((select private.is_content_admin()));
drop policy if exists council_subject_insert on public.subjects;
create policy council_subject_insert on public.subjects for insert
 to authenticated with check ((select private.is_content_admin()));
drop policy if exists council_subject_update on public.subjects;
create policy council_subject_update on public.subjects for update
 to authenticated using ((select private.is_content_admin()))
 with check ((select private.is_content_admin()));
drop policy if exists council_courses_insert on public.courses;
create policy council_courses_insert on public.courses for insert
 to authenticated with check ((select private.is_content_admin()));
drop policy if exists council_courses_update on public.courses;
create policy council_courses_update on public.courses for update
 to authenticated using ((select private.is_content_admin()))
 with check ((select private.is_content_admin()));

-- Notes: editorial changes allowed, permanent deletion unchanged.
drop policy if exists council_notes_select on public.notes;
create policy council_notes_select on public.notes for select
 to authenticated using ((select private.is_content_admin()));
drop policy if exists council_notes_insert on public.notes;
create policy council_notes_insert on public.notes for insert
 to authenticated with check ((select private.is_content_admin()));
drop policy if exists council_notes_update on public.notes;
create policy council_notes_update on public.notes for update
 to authenticated using ((select private.is_content_admin()))
 with check ((select private.is_content_admin()));

-- Newsroom: edit/publish/archive without permanent bulk deletion or editor grants.
drop policy if exists council_updates_read on public.university_updates;
create policy council_updates_read on public.university_updates for select
 to authenticated using ((select private.is_content_admin()));
drop policy if exists council_updates_insert on public.university_updates;
create policy council_updates_insert on public.university_updates for insert
 to authenticated with check ((select private.is_content_admin()));
drop policy if exists council_updates_edit on public.university_updates;
create policy council_updates_edit on public.university_updates for update
 to authenticated using ((select private.is_content_admin()))
 with check ((select private.is_content_admin()));

-- Upgrade the two already-created Council IDs in place. No passwords or
-- Auth user identities change. If an account has been deleted, fail closed.
do $activate$
declare count_accounts integer;
begin
 select count(*) into count_accounts from private.admin_login_ids
 where login_id in ('COUNCIL-ADMIN-01','COUNCIL-ADMIN-02');
 if count_accounts<>2 then raise exception 'Expected exactly two Council identities'; end if;
 if exists(select 1 from private.admin_login_ids a
 join public.staff_members m on m.user_id=a.user_id where m.role='admin')
 then raise exception 'Council account unexpectedly has full administrative access';end if;
 insert into public.staff_members(user_id,role,source)
 select a.user_id,'university_admin','legacy'
 from private.admin_login_ids a
 where a.login_id in ('COUNCIL-ADMIN-01','COUNCIL-ADMIN-02')
 on conflict(user_id) do update set role='university_admin',source='legacy';
end $activate$;
commit;