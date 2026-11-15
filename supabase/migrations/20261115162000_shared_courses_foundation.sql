-- Expand-only foundation: preserve subject IDs, note IDs, R2 storage and existing browse URLs.
-- A course is a canonical academic identity. A subject is its department/semester offering.
begin;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null check (length(trim(code)) between 1 and 32),
  name text not null check (length(trim(name)) between 1 and 160),
  created_at timestamptz not null default now()
);
-- Do not merge unrelated courses that coincidentally reuse a code.
create unique index if not exists courses_identity_key
  on public.courses (lower(btrim(code)), lower(btrim(name)));

alter table public.courses enable row level security;
revoke all on public.courses from anon, authenticated;
grant select on public.courses to anon, authenticated;
grant insert, update, delete on public.courses to authenticated;
drop policy if exists courses_read on public.courses;
create policy courses_read on public.courses
  for select to anon, authenticated using (true);
drop policy if exists courses_admin on public.courses;
create policy courses_admin on public.courses
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

alter table public.subjects
  add column if not exists course_id uuid references public.courses(id);

-- Pick one canonical record per normalized (code,name), without changing offerings.
insert into public.courses (code,name)
select min(btrim(code)), min(btrim(name))
from public.subjects
group by lower(btrim(code)), lower(btrim(name))
on conflict do nothing;

update public.subjects s
set course_id = c.id
from public.courses c
where lower(btrim(c.code)) = lower(btrim(s.code))
  and lower(btrim(c.name)) = lower(btrim(s.name));

-- Maintain compatibility with older staff actions that insert subjects directly.
-- Editing an individual offering's code/name detaches it from its old shared course
-- instead of silently renaming the course used by other departments.
create or replace function private.bind_subject_course()
returns trigger
language plpgsql
set search_path = ''
as $$
declare canonical record;
begin
  if tg_op = 'UPDATE'
      and new.course_id is not distinct from old.course_id
      and (new.code is distinct from old.code or new.name is distinct from old.name) then
    new.course_id := null;
  end if;

  if new.course_id is not null then
    select c.code, c.name into canonical
    from public.courses c where c.id = new.course_id;
    if not found then raise exception 'Selected shared course was not found'; end if;
    new.code := canonical.code;
    new.name := canonical.name;
  else
    insert into public.courses(code,name)
    values (btrim(new.code),btrim(new.name))
    on conflict do nothing;
    select c.id,c.code,c.name into canonical
      from public.courses c
      where lower(btrim(c.code)) = lower(btrim(new.code))
        and lower(btrim(c.name)) = lower(btrim(new.name));
    if not found then raise exception 'Could not resolve shared course'; end if;
    new.course_id := canonical.id;
    new.code := canonical.code;
    new.name := canonical.name;
  end if;
  return new;
end;
$$;
revoke all on function private.bind_subject_course() from public;
drop trigger if exists bind_subject_course_before_write on public.subjects;
create trigger bind_subject_course_before_write
  before insert or update of course_id,code,name on public.subjects
  for each row execute function private.bind_subject_course();

alter table public.subjects alter column course_id set not null;
create index if not exists subjects_course_id_idx on public.subjects(course_id);

-- Canonical edits intentionally cascade across offerings while their own
-- department, semester and lecturer arrays remain independent.
create or replace function private.propagate_course_identity()
returns trigger language plpgsql set search_path = '' as $$
begin
  update public.subjects s
  set code = new.code, name = new.name
  where s.course_id = new.id;
  return new;
end;
$$;
revoke all on function private.propagate_course_identity() from public;
drop trigger if exists propagate_course_identity_after_update on public.courses;
create trigger propagate_course_identity_after_update
  after update of code,name on public.courses
  for each row
  when (new.code is distinct from old.code or new.name is distinct from old.name)
  execute function private.propagate_course_identity();

-- This is metadata only. Note IDs, current subject_id links, existing
-- lecturer credits and all private PDF/WebP object paths remain unchanged.
commit;
