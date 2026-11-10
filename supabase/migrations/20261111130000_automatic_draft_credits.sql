-- Derive credits from trusted account identity and selected subject catalogue.
-- Keep existing RPC signature for backwards compatibility; ignore caller-supplied credits.
begin;
create or replace function public.create_note_draft(
 p_subject_id uuid,p_title text,p_description text default '',
 p_tags text[] default '{}',p_lecturer_names text[] default '{}',
 p_contributor_name text default ''
) returns uuid language plpgsql security invoker set search_path='' as $$
declare note_id uuid := gen_random_uuid();
        verified_name text;
begin
 if not private.is_staff() then raise insufficient_privilege using message='Staff membership required'; end if;
 verified_name := coalesce(public.account_profile()->>'student_name','');
 insert into public.notes(
  id,subject_id,contributor_id,title,description,tags,
  lecturer_names,assigned_lecturer_names,contributor_name
 ) values (
  note_id,p_subject_id,auth.uid(),p_title,p_description,p_tags,
  '{}'::text[],'{}'::text[],verified_name
 );
 insert into public.note_files(note_id,object_path)
 values(note_id,note_id::text||'/document.pdf');
 return note_id;
end;
$$;
commit;
