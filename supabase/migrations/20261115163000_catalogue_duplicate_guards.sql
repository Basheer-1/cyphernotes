-- Case-insensitive duplicate protection; no existing rows are changed.
begin;
create unique index if not exists departments_name_normalized_unique
  on public.departments (lower(btrim(name)));
create unique index if not exists departments_slug_normalized_unique
  on public.departments (lower(btrim(slug)));
create unique index if not exists subjects_offering_code_normalized_unique
  on public.subjects (department_id, semester, lower(btrim(code)));
-- Lecturer names may repeat in DIFFERENT department/semester offerings,
-- but not twice in the SAME offering.
create or replace function private.unique_lecturer_array(names text[])
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(
    (select count(*) = count(distinct lower(btrim(t.name)))
       from unnest(names) as t(name)), true
  );
$$;
revoke all on function private.unique_lecturer_array(text[]) from public;
alter table public.subjects
  add constraint subjects_unique_lecturers
  check (private.unique_lecturer_array(lecturer_names));
commit;
