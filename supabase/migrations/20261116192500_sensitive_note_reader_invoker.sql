-- Public RPC is a non-privileged wrapper; the existing private verifier
-- performs its own authenticated Student Card/session checks.
begin;
create or replace function public.can_read_sensitive_notes()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_student_card_verified(); $$;
revoke all on function public.can_read_sensitive_notes() from public, anon;
grant execute on function public.can_read_sensitive_notes() to authenticated;
commit;