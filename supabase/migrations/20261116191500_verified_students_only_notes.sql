-- Verified-student-only notes: public catalogue, restricted private media.
-- Additive, defaults all existing notes to public reading.
begin;
alter table public.notes
  add column if not exists is_sensitive boolean not null default false;

comment on column public.notes.is_sensitive is
  'Only Student Card-verified accounts may receive published R2 page URLs. Metadata remains public.';

create or replace function public.can_read_sensitive_notes()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_student_card_verified();
$$;
revoke all on function public.can_read_sensitive_notes() from public, anon;
grant execute on function public.can_read_sensitive_notes() to authenticated;

create or replace function private.lock_published_note_classification()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status = 'published'
     and new.is_sensitive is distinct from old.is_sensitive then
    raise exception 'Unpublish note before changing sensitive classification';
  end if;
  return new;
end;
$$;
revoke all on function private.lock_published_note_classification() from public;
drop trigger if exists lock_published_note_classification on public.notes;
create trigger lock_published_note_classification
  before update on public.notes for each row
  execute function private.lock_published_note_classification();

commit;