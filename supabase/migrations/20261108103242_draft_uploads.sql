-- One transaction creates both metadata rows; permissions remain those of the caller.
begin;
create function public.create_note_draft(p_subject_id uuid, p_title text, p_description text default '')
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  note_id uuid := gen_random_uuid();
begin
  if not private.is_staff() then
    raise insufficient_privilege using message = 'Staff membership required';
  end if;
  insert into public.notes(id, subject_id, contributor_id, title, description, status)
  values (note_id, p_subject_id, auth.uid(), p_title, p_description, 'draft');
  insert into public.note_files(note_id, object_path)
  values (note_id, note_id::text || '/document.pdf');
  return note_id;
end;
$$;
revoke all on function public.create_note_draft(uuid,text,text) from public, anon;
grant execute on function public.create_note_draft(uuid,text,text) to authenticated;
commit;
