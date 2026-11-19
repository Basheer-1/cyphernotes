begin;
-- The same enrollment gate also applies to direct Supabase data requests.
-- Keep every preexisting identity, session-expiry, verification and revocation check.
create or replace function private.is_student()
returns boolean language sql stable security definer set search_path='' as $body$
 select exists(select 1 from private.approved_students d
 join private.student_identities i on i.student_id=d.student_id and i.user_id=d.auth_user_id
 join auth.users u on u.id=i.user_id and lower(u.email)=d.verified_email
 join private.student_sessions g on g.user_id=u.id
 join auth.sessions a on a.id=g.session_id and a.user_id=u.id
 where u.id=(select auth.uid()) and (u.banned_until is null or u.banned_until<=now())
 and d.active and d.account_status='active' and d.email_verified_at is not null
 and (d.verification_status='verified' or
      (d.verification_status in ('pending','submitted') and d.provisional_until>now()))
 and exists(select 1 from private.student_password_setup ps where ps.user_id=u.id)
 and g.revoked_at is null and g.expires_at>now()
 and (a.not_after is null or a.not_after>now())
 and g.session_id::text=(select auth.jwt()->>'session_id'));
$body$;

commit;
