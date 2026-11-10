-- Per-account reading library. Published notes only; no anonymous access or file paths.
begin;
create table public.note_library (
  user_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  saved boolean not null default false,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
create index note_library_user_recent on public.note_library(user_id,updated_at desc);
alter table public.note_library enable row level security;
revoke all on public.note_library from public,anon;
grant select,insert,update,delete on public.note_library to authenticated;
create policy note_library_read on public.note_library for select to authenticated
  using (user_id=(select auth.uid()) and (select private.can_read_education()));
create policy note_library_insert on public.note_library for insert to authenticated
  with check (user_id=(select auth.uid()) and (select private.can_read_education())
    and exists(select 1 from public.notes n where n.id=note_id and n.status='published' and n.active_render_id is not null));
create policy note_library_update on public.note_library for update to authenticated
  using (user_id=(select auth.uid()) and (select private.can_read_education()))
  with check (user_id=(select auth.uid()) and (select private.can_read_education())
    and exists(select 1 from public.notes n where n.id=note_id and n.status='published' and n.active_render_id is not null));
create policy note_library_delete on public.note_library for delete to authenticated
  using (user_id=(select auth.uid()) and (select private.can_read_education()));

create function public.set_note_library_flag(p_note_id uuid,p_flag text,p_value boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if auth.uid() is null or p_note_id is null or p_value is null or
     p_flag not in ('saved','completed') or not private.can_read_education() then
    raise insufficient_privilege;
  end if;
  if not exists(select 1 from public.notes n
    where n.id=p_note_id and n.status='published' and n.active_render_id is not null) then
    raise insufficient_privilege;
  end if;
  if p_flag='saved' then
    insert into public.note_library(user_id,note_id,saved)
      values(auth.uid(),p_note_id,p_value)
    on conflict(user_id,note_id) do update set
      saved=excluded.saved,updated_at=now();
  else
    insert into public.note_library(user_id,note_id,completed)
      values(auth.uid(),p_note_id,p_value)
    on conflict(user_id,note_id) do update set
      completed=excluded.completed,updated_at=now();
  end if;
end $$;
revoke all on function public.set_note_library_flag(uuid,text,boolean) from public,anon;
grant execute on function public.set_note_library_flag(uuid,text,boolean) to authenticated;
commit;
