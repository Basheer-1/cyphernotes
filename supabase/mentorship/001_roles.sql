-- Additive mentorship roles, isolated from existing staff roles.
begin;
create table private.mentorship_mentors (
  student_id text primary key references private.approved_students(student_id),
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now()
);
alter table private.mentorship_mentors enable row level security;
revoke all on private.mentorship_mentors from public, anon, authenticated;
create function private.mentorship_student_id() returns text
language sql stable security definer set search_path = '' as $$
 select a.student_id from private.approved_students a
 join private.student_identities i on i.student_id=a.student_id and i.user_id=a.auth_user_id
 where a.auth_user_id=auth.uid() and private.is_student()
 and a.active and a.account_status='active' and a.verification_status='verified'
 and a.email_verified_at is not null
$$;
revoke all on function private.mentorship_student_id() from public, anon, authenticated;
create function public.mentorship_access() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare sid text := private.mentorship_student_id();
begin
 return jsonb_build_object('student', sid is not null,
 'mentor', sid is not null and exists(select 1 from private.mentorship_mentors m where m.student_id=sid),
 'admin', private.is_content_admin(),
 'profile', (select jsonb_build_object('student_id',a.student_id,'student_name',a.student_name,'department',a.department) from private.approved_students a where a.student_id=sid));
end;
$$;
create function public.mentorship_set_mentor(p_student_id text,p_enable boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare sid text;
begin
 if auth.uid() is null or not private.is_content_admin() then raise insufficient_privilege; end if;
 select a.student_id into sid from private.approved_students a where lower(a.student_id)=lower(btrim(p_student_id));
 if sid is null then raise exception 'Student not found'; end if;
 if p_enable then
  if not exists(select 1 from private.approved_students a join private.student_identities i on i.student_id=a.student_id and i.user_id=a.auth_user_id join auth.users u on u.id=a.auth_user_id where a.student_id=sid and a.active and a.account_status='active' and a.verification_status='verified' and a.email_verified_at is not null and lower(u.email)=lower(a.verified_email) and (u.banned_until is null or u.banned_until<=now())) then raise exception 'Verified active student required'; end if;
  insert into private.mentorship_mentors(student_id,assigned_by) values(sid,auth.uid()) on conflict do nothing;
 else
  delete from private.mentorship_mentors where student_id=sid;
 end if;
end;
$$;
revoke all on function public.mentorship_access() from public, anon;
revoke all on function public.mentorship_set_mentor(text,boolean) from public, anon;
grant execute on function public.mentorship_access() to authenticated;
grant execute on function public.mentorship_set_mentor(text,boolean) to authenticated;
commit;
