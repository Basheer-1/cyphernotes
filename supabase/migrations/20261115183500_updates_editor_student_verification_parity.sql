-- Align newsroom editor access with EXACT contributor Student Card verification gate.
-- Additive, non-destructive. Keep all existing editor grants/other staff roles intact.
begin;

create or replace function private.is_updates_editor()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_student_card_verified()
    and exists (
      select 1 from public.updates_editors e
      where e.user_id = (select auth.uid())
    );
$$;
revoke all on function private.is_updates_editor() from public;
grant execute on function private.is_updates_editor() to authenticated;

create or replace function public.admin_set_updates_editor(
  p_student_id text, p_enable boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise exception 'Administrator access required';
  end if;

  -- Grant only to the same verified roster/student-card account identity that
  -- the contributor workflow requires. Never trust a typed Student ID alone.
  select a.auth_user_id into target
    from private.approved_students a
    join private.student_identities i on i.student_id=a.student_id
      and i.user_id=a.auth_user_id
    join auth.users u on u.id=a.auth_user_id
    where lower(btrim(a.student_id))=lower(btrim(p_student_id))
      and a.active
      and a.account_status='active'
      and a.verification_status='verified'
      and a.email_verified_at is not null
      and a.verified_email is not null
      and lower(u.email)=lower(a.verified_email)
      and (u.banned_until is null or u.banned_until<=now());

  if target is null then
    raise exception 'Student Card approval and verified active student account required';
  end if;

  if p_enable then
    insert into public.updates_editors(user_id,assigned_by)
    values(target,(select auth.uid()))
    on conflict (user_id) do nothing;
  else
    delete from public.updates_editors where user_id=target;
  end if;
end;
$$;
revoke all on function public.admin_set_updates_editor(text,boolean) from public,anon;
grant execute on function public.admin_set_updates_editor(text,boolean) to authenticated;

commit;
