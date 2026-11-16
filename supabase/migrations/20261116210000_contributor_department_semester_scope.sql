-- Contributor note uploads limited to VERIFIED directory department and admin-assigned
-- current semester. Admins retain cross-department catalogue/publishing powers.
-- No automatic guesses from enrolment-year IDs; unset semester fails closed.
begin;

create or replace function public.contributor_upload_scope()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare
  v_dept uuid;
  v_name text;
  v_semester smallint;
begin
  if (select auth.uid()) is null or not private.is_staff() then
    return jsonb_build_object('eligible',false,'reason','contributor_access_required');
  end if;
  if private.is_admin() then
    return jsonb_build_object('eligible',true,'admin',true);
  end if;
  if not private.is_student_card_verified() then
    return jsonb_build_object('eligible',false,'reason','verification_required');
  end if;
  select dep.id,dep.name,a.semester into v_dept,v_name,v_semester
    from private.approved_students a
    join private.student_identities i on i.student_id=a.student_id
      and i.user_id=a.auth_user_id
    left join public.departments dep on
      lower(btrim(dep.name))=lower(btrim(a.department))
    where a.auth_user_id=(select auth.uid()) and a.active
      and a.account_status='active' and a.verification_status='verified'
    limit 1;
  if v_dept is null then
    return jsonb_build_object('eligible',false,'reason','department_not_mapped');
  end if;
  if v_semester is null or v_semester not between 1 and 8 then
    return jsonb_build_object('eligible',false,'reason','semester_not_assigned',
      'department_id',v_dept,'department',v_name);
  end if;
  return jsonb_build_object('eligible',true,'admin',false,
    'department_id',v_dept,'department',v_name,'semester',v_semester);
end;
$$;
revoke all on function public.contributor_upload_scope() from public,anon;
grant execute on function public.contributor_upload_scope() to authenticated;

-- Called from the table trigger, so even direct REST/SDK requests can't
-- choose a subject outside the author's verified department/semester.
create or replace function private.enforce_contributor_note_subject()
returns trigger language plpgsql security definer set search_path=''
as $$
declare scope jsonb;
begin
  if (select auth.uid()) is null then
    raise insufficient_privilege using message='Authenticated contributor required';
  end if;
  if private.is_admin() then return new; end if;
  scope := public.contributor_upload_scope();
  if coalesce((scope->>'eligible')::boolean,false) is not true then
    raise insufficient_privilege using message='Verified department and admin-assigned semester required';
  end if;
  if not exists(
    select 1 from public.subjects s
    where s.id=new.subject_id
      and s.department_id=(scope->>'department_id')::uuid
      and s.semester=(scope->>'semester')::integer
  ) then
    raise insufficient_privilege using message='Contributors may upload only for their verified department and assigned semester';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_contributor_note_subject() from public,anon,authenticated;
drop trigger if exists contributor_note_subject_scope on public.notes;
create trigger contributor_note_subject_scope
before insert or update of subject_id on public.notes
for each row execute function private.enforce_contributor_note_subject();

-- The existing approved_students.semester field is controlled by admins,
-- and can be left NULL to block uploads until confirmed.
create or replace function public.admin_assign_contributor_semester(
  p_student_id text,
  p_semester integer
) returns void language plpgsql security definer set search_path=''
as $$
declare updated_id text;
begin
  if (select auth.uid()) is null or not private.is_admin() then
    raise insufficient_privilege using message='Administrator required';
  end if;
  if p_semester is null or p_semester not between 1 and 8 then
    raise exception 'Semester must be 1 through 8';
  end if;
  update private.approved_students a
    set semester=p_semester,updated_at=now()
    where lower(btrim(a.student_id))=lower(btrim(p_student_id))
      and a.active and a.account_status='active'
      and a.verification_status='verified'
      and a.student_card_verified_at is not null
      and exists(
        select 1 from private.student_identities i
        where i.student_id=a.student_id and i.user_id=a.auth_user_id
      )
    returning a.student_id into updated_id;
  if updated_id is null then
    raise exception 'No active, Student Card-verified and linked student ID found';
  end if;
end;
$$;
revoke all on function public.admin_assign_contributor_semester(text,integer)
from public,anon;
grant execute on function public.admin_assign_contributor_semester(text,integer)
to authenticated;

commit;