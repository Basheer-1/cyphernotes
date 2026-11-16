-- Finalize private R2 metadata without invoking admin-only RPC as service_role.
-- PL/pgSQL does not guarantee short-circuit function evaluation in AND.
-- For authenticated writers, preserve the exact admin publication restrictions.
begin;
create or replace function private.updates_touch_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.author_id is distinct from old.author_id
    or new.created_at is distinct from old.created_at
    or new.slug is distinct from old.slug then
    raise exception 'Update identity and URL are immutable';
  end if;
  if current_user <> 'service_role' then
    if new.cover_path is distinct from old.cover_path then
      raise exception 'Cover images must be verified by the media service';
    end if;
    if new.published_at is distinct from old.published_at
      or new.published_by is distinct from old.published_by
      or new.is_pinned is distinct from old.is_pinned then
      if not private.is_admin() then
        raise exception 'Only administrators can set publication metadata';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function private.updates_touch_guard() from public;
commit;