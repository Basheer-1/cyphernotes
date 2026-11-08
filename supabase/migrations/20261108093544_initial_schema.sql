-- Apply once through Supabase migrations, as the database owner.
begin;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'contributor')),
  created_at timestamptz not null default now()
);
-- No client writes, even for admins. Provision through a trusted operator.
alter table public.staff_members enable row level security;
revoke all on public.staff_members from anon, authenticated;
grant select on public.staff_members to authenticated;
create policy staff_read_self on public.staff_members for select to authenticated
  using (user_id = (select auth.uid()));

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_members where user_id = (select auth.uid()));
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_members where user_id = (select auth.uid()) and role = 'admin');
$$;
revoke all on function private.is_staff(), private.is_admin() from public;
grant execute on function private.is_staff(), private.is_admin() to authenticated;

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id),
  semester smallint not null check (semester between 1 and 8),
  name text not null check (length(trim(name)) between 1 and 160),
  code text not null check (length(trim(code)) between 1 and 32),
  unique (department_id, semester, code)
);
create index subjects_browse_idx on public.subjects(department_id, semester);
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  contributor_id uuid not null references auth.users(id),
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '' check (length(description) <= 4000),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notes_subject_status_idx on public.notes(subject_id, status);
create index notes_contributor_idx on public.notes(contributor_id);
-- File locations are intentionally separate from publicly readable metadata.
create table public.note_files (
  note_id uuid primary key references public.notes(id) on delete cascade,
  object_path text not null unique,
  constraint canonical_pdf_path check (object_path = note_id::text || '/document.pdf')
);

create function private.touch_note() returns trigger language plpgsql
set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.contributor_id is distinct from old.contributor_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Note identity and ownership are immutable';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.touch_note() from public;
create trigger notes_touch before update on public.notes
for each row execute function private.touch_note();

alter table public.departments enable row level security;
alter table public.subjects enable row level security;
alter table public.notes enable row level security;
alter table public.note_files enable row level security;
revoke all on public.departments, public.subjects, public.notes, public.note_files from anon, authenticated;
grant select on public.departments, public.subjects, public.notes to anon, authenticated;
grant insert, update, delete on public.departments, public.subjects, public.notes to authenticated;
grant select, insert, update, delete on public.note_files to authenticated;

create policy departments_read on public.departments for select to anon, authenticated using (true);
create policy departments_admin on public.departments for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy subjects_read on public.subjects for select to anon, authenticated using (true);
create policy subjects_admin on public.subjects for all to authenticated
using ((select private.is_admin())) with check ((select private.is_admin()));
create policy notes_public on public.notes for select to anon, authenticated using (status = 'published');
create policy notes_staff_read on public.notes for select to authenticated
using ((select private.is_admin()) or ((select private.is_staff()) and contributor_id = (select auth.uid())));
create policy notes_insert on public.notes for insert to authenticated
with check ((select private.is_admin()) or ((select private.is_staff()) and contributor_id = (select auth.uid()) and status = 'draft'));
create policy notes_update on public.notes for update to authenticated
using ((select private.is_admin()) or ((select private.is_staff()) and contributor_id = (select auth.uid()) and status = 'draft'))
with check ((select private.is_admin()) or ((select private.is_staff()) and contributor_id = (select auth.uid()) and status = 'draft'));
create policy notes_delete on public.notes for delete to authenticated
using ((select private.is_admin()) or ((select private.is_staff()) and contributor_id = (select auth.uid()) and status = 'draft'));

create function private.can_manage_note(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.notes where id = target and contributor_id = (select auth.uid())
      and status = 'draft' and private.is_staff()
  );
$$;
create function private.can_read_note_file(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (
    select 1 from public.notes where id = target and contributor_id = (select auth.uid()) and private.is_staff()
  );
$$;
revoke all on function private.can_manage_note(uuid), private.can_read_note_file(uuid) from public;
grant execute on function private.can_manage_note(uuid), private.can_read_note_file(uuid) to authenticated;
create policy files_read on public.note_files for select to authenticated
using (private.can_read_note_file(note_id));
create policy files_insert on public.note_files for insert to authenticated
with check (private.can_manage_note(note_id));
create policy files_delete on public.note_files for delete to authenticated
using (private.can_manage_note(note_id));
-- No UPDATE policy: a file path is immutable. Remove and re-create while draft.
commit;
