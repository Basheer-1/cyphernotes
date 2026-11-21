-- M5: account-owned note bookmarks shared by website and mobile.
-- Additive; no existing notes, student records or sessions are modified.
begin;
create table public.note_bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
create index note_bookmarks_latest_by_owner
  on public.note_bookmarks (user_id, created_at desc);
alter table public.note_bookmarks enable row level security;
revoke all on public.note_bookmarks from anon, authenticated;
grant select, insert, delete on public.note_bookmarks to authenticated;

-- RLS is defense in depth: only the token's own records can be accessed.
-- Read path is scoped to published notes, so an unpublished note disappears
-- from bookmarks without leaking note metadata.
create policy note_bookmarks_read_own on public.note_bookmarks
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (select 1 from public.notes n
      where n.id = note_id and n.status = 'published')
  );
create policy note_bookmarks_insert_own on public.note_bookmarks
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.notes n
      where n.id = note_id and n.status = 'published')
  );
create policy note_bookmarks_delete_own on public.note_bookmarks
  for delete to authenticated
  using (user_id = (select auth.uid()));

comment on table public.note_bookmarks is
  'M5 per-account bookmarks; reader-grant authorization is also checked at the API boundary.';
commit;
