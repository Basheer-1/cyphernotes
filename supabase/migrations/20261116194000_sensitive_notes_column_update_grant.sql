-- Allow existing authenticated staff to edit the new draft access flag.
-- Keep the narrow column privilege and rely on the existing notes UPDATE RLS
-- (owner/admin, draft only) and published-classification trigger.
begin;
grant update (is_sensitive) on table public.notes to authenticated;
commit;