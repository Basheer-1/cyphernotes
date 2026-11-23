-- Deny stale-but-not-expired JWTs the ability to revoke newer sessions.
-- Session management only works while the caller's own GoTrue session
-- exists, and is serialized against the existing four-device login trigger.
create or replace function public.revoke_student_sessions(p_all boolean default false)
returns void language plpgsql security definer set search_path = '' as $fn$
declare
  v_user_id uuid := auth.uid();
  v_session_id uuid := nullif(auth.jwt()->>'session_id','')::uuid;
begin
  if v_user_id is null or v_session_id is null then
    raise insufficient_privilege using message = 'Live session required';
  end if;
  perform pg_advisory_xact_lock(742019, hashtext(v_user_id::text));
  if not exists (
    select 1 from auth.sessions s
    where s.id=v_session_id and s.user_id=v_user_id
      and (s.not_after is null or s.not_after>now())
  ) then
    raise insufficient_privilege using message = 'Session already revoked';
  end if;
  update private.student_sessions ss
     set revoked_at=now()
     where ss.user_id=v_user_id and ss.revoked_at is null
       and (coalesce(p_all,false) or ss.session_id=v_session_id);
  delete from auth.sessions s
    where s.user_id=v_user_id
      and (coalesce(p_all,false) or s.id=v_session_id);
end $fn$;
revoke all on function public.revoke_student_sessions(boolean) from public, anon;
grant execute on function public.revoke_student_sessions(boolean) to authenticated;