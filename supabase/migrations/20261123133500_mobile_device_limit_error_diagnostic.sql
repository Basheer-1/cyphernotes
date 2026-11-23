-- Service-role-only diagnostic when GoTrue wraps the four-device trigger
-- rejection in a generic HTTP 500 during password sign-in.
create or replace function public.student_mobile_device_limit_reached(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $fn$
  select (select count(*) from auth.sessions s
    where s.user_id = p_user_id
      and (s.not_after is null or s.not_after > now())) >= 4;
$fn$;
revoke all on function public.student_mobile_device_limit_reached(uuid) from public, anon, authenticated;
grant execute on function public.student_mobile_device_limit_reached(uuid) to service_role;
