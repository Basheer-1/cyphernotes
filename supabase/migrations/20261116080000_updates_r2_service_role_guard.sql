-- Cover finalization is performed exclusively by the private media function.
-- Supabase service credentials may be secret API keys instead of JWTs;
-- PostgREST switches the effective DB role to service_role for both.
begin;
create or replace function private.updates_touch_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.author_id is distinct from old.author_id
    or new.created_at is distinct from old.created_at
    or new.slug is distinct from old.slug then
    raise exception 'Update identity and URL are immutable';
  end if;
  if new.cover_path is distinct from old.cover_path
    and current_user <> 'service_role' then
    raise exception 'Cover images must be verified by the media service';
  end if;
  if not private.is_admin() and current_user <> 'service_role' then
    if new.published_at is distinct from old.published_at
      or new.published_by is distinct from old.published_by
      or new.is_pinned is distinct from old.is_pinned then
      raise exception 'Only administrators can set publication metadata';
    end if;
  end if;
  new.updated_at := now();
  return new;
end; $$;
create or replace function private.updates_cover_insert_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.cover_path is not null and current_user <> 'service_role' then
    raise exception 'Cover images must be verified by the media service';
  end if;
  return new;
end; $$;
revoke all on function private.updates_touch_guard() from public;
revoke all on function private.updates_cover_insert_guard() from public;
commit;