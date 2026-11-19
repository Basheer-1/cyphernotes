-- Password login extends existing OTP-only identity and session authorization.
-- No data backfill, auth user replacement, or changes to student verification states.
begin;

create or replace function public.begin_student_password_login(
  p_student_id text, p_lookup_key text
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare d private.approved_students%rowtype;
begin
  -- Broker only; all invalid/over-budget IDs get identical login responses.
  if not private.student_budget('password:global',600)
     or not private.student_budget('password:'||p_lookup_key,10) then
    return null;
  end if;
  select * into d from private.approved_students
    where student_id=p_student_id and active and account_status='active'
      and verified_email is not null and auth_user_id is not null;
  if not found then return null; end if;
  if not exists(
    select 1 from private.student_identities i
    join auth.users u on u.id=i.user_id
    where i.student_id=d.student_id and i.user_id=d.auth_user_id
      and lower(u.email)=d.verified_email
      and (u.banned_until is null or u.banned_until<=now())
  ) then return null; end if;
  return jsonb_build_object('email',d.verified_email,'user_id',d.auth_user_id);
end $fn$;
revoke all on function public.begin_student_password_login(text,text) from public,anon,authenticated;
grant execute on function public.begin_student_password_login(text,text) to service_role;

-- Password authentication must register its *new* Supabase Auth session under the
-- original reader-grant system, otherwise student RLS rejects valid password logins.
create or replace function public.register_student_password_session()
returns boolean language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid();
declare sid uuid;
begin
  if uid is null or auth.jwt()->>'session_id' is null then return false; end if;
  begin sid := (auth.jwt()->>'session_id')::uuid;
  exception when invalid_text_representation then return false; end;
  if not exists(
    select 1 from private.approved_students d
    join private.student_identities i on i.student_id=d.student_id
      and i.user_id=d.auth_user_id
    join auth.users u on u.id=d.auth_user_id
    join auth.sessions s on s.id=sid and s.user_id=u.id
    where u.id=uid and lower(u.email)=d.verified_email
      and d.active and d.account_status='active'
      and d.email_verified_at is not null
      and (d.verification_status='verified'
        or (d.verification_status in ('pending','submitted')
            and d.provisional_until>now()))
      and (u.banned_until is null or u.banned_until<=now())
      and (s.not_after is null or s.not_after>now())
  ) then return false; end if;
  insert into private.student_sessions(session_id,user_id)
    values(sid,uid)
    on conflict(session_id) do nothing;
  return exists(select 1 from private.student_sessions
    where session_id=sid and user_id=uid and revoked_at is null and expires_at>now());
end $fn$;
revoke all on function public.register_student_password_session() from public,anon;
grant execute on function public.register_student_password_session() to authenticated;

commit;
