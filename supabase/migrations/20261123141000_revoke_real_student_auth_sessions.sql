-- Revoking a student session must free its actual GoTrue device slot.
-- The former routine only changed private.student_sessions, leaving
-- auth.sessions and its refresh token rows counted by enforce_four_sessions.
create or replace function public.revoke_student_sessions(p_all boolean default false)
returns void language plpgsql security definer set search_path = '' as $fn$
declare
  v_user_id uuid := auth.uid();
  v_session_id uuid;
begin
  if v_user_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  v_session_id := nullif(auth.jwt()->>'session_id','')::uuid;
  if not coalesce(p_all,false) and v_session_id is null then
    raise invalid_parameter_value using message = 'Current session unavailable';
  end if;
  -- Mark all corresponding reader grants revoked *before* deleting GoTrue
  -- sessions. Other users' rows cannot be touched by this RPC.
  update private.student_sessions
    set revoked_at=now()
    where user_id=v_user_id
      and revoked_at is null
      and (coalesce(p_all,false) or session_id=v_session_id);
  -- Cascades to refresh tokens, MFA claims and device nicknames.
  delete from auth.sessions s
    where s.user_id=v_user_id
      and (coalesce(p_all,false) or s.id=v_session_id);
end $fn$;
revoke all on function public.revoke_student_sessions(boolean) from public,anon;
grant execute on function public.revoke_student_sessions(boolean) to authenticated;
