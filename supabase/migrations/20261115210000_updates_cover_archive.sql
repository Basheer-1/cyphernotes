-- Cover images live ONLY in the already-configured private R2 media bucket.
-- Optional cover, never required for publishing. Existing articles stay unchanged.
begin;
alter table public.university_updates
  add column if not exists cover_path text
    check (cover_path is null or cover_path ~ '^updates/[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$');
create index if not exists updates_expiry_idx
  on public.university_updates(deadline_date) where status='published' and deadline_date is not null;

-- Clients cannot forge image paths. Only our Edge Function's service JWT may
-- assign/replace cover_path after verifying the actual private R2 object.
create or replace function private.updates_cover_insert_guard()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.cover_path is not null
      and coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Cover images must be verified by the media service';
  end if;
  return new;
end;
$$;
revoke all on function private.updates_cover_insert_guard() from public;
drop trigger if exists updates_cover_insert_guard on public.university_updates;
create trigger updates_cover_insert_guard before insert on public.university_updates
  for each row execute function private.updates_cover_insert_guard();

create or replace function private.updates_touch_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.author_id is distinct from old.author_id
    or new.created_at is distinct from old.created_at
    or new.slug is distinct from old.slug then
    raise exception 'Update identity and URL are immutable';
  end if;
  if new.cover_path is distinct from old.cover_path
     and coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'Cover images must be verified by the media service';
  end if;
  if not private.is_admin() and coalesce(auth.jwt()->>'role','') <> 'service_role' then
    if new.published_at is distinct from old.published_at
      or new.published_by is distinct from old.published_by
      or new.is_pinned is distinct from old.is_pinned then
      raise exception 'Only administrators can set publication metadata';
    end if;
  end if;
  new.updated_at:=now();
  return new;
end; $$;

-- Even if scheduled archiving lags, expired notices are immediately absent
-- from anonymous/public requests (Karachi local calendar date).
drop policy if exists university_updates_public_read on public.university_updates;
create policy university_updates_public_read on public.university_updates
  for select to anon,authenticated
  using (status='published'
    and (deadline_date is null or deadline_date >= (now() at time zone 'Asia/Karachi')::date));

-- Archive as an actual persisted status, hourly. No images deleted automatically.
select cron.schedule(
  'university-updates-archive-past-deadline',
  '5 * * * *',
  $$update public.university_updates set status='archived'
      where status='published' and deadline_date < (now() at time zone 'Asia/Karachi')::date$$
);
commit;